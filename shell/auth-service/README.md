# Auth service

`@brains/auth-service` owns the embedded authentication, authorization-subject, and private identity runtime for a brain. It provides OAuth/OIDC metadata and grants, WebAuthn passkeys, browser sessions, people and users, role/status enforcement, identity claims, exact interface-principal grants, invitation state, audit events, and A2A signing/trust persistence.

## Boundaries

Auth state is private runtime state, not content:

- durable authored content remains entity-driven and may be synchronized through `brain-data`;
- auth state lives in `auth.db` outside `brain-data` and must be persisted by deployments;
- Anchor profile content remains owned by the identity/Studio boundary;
- channel descriptors and delivery providers are owned by message interfaces through the app-scoped channel registry;
- deployment mounts, remote backup retention, and point-in-time recovery are operator concerns.

Studio hosts the browser management presentation. Its Account workspace uses this package's session-derived `/auth/account/*` self-service contracts without role or status mutation, while Admin-owned declarative workspaces use the Admin-only `/auth/admin/*` operations. Auth-service retains route, authorization, same-origin, invariant, and audit ownership for both families.

## Runtime database

The default database is `./data/auth/auth.db`. [`runtime-schema.ts`](./src/runtime-schema.ts) is the canonical schema, and [`drizzle/`](./drizzle/) contains the generated migration history. The local database enables foreign keys, WAL, and a busy timeout; its directory and file are restricted to `0700` and `0600`. An optional embedded-replica configuration can synchronize the local file with a private remote libSQL primary.

Deployments must persist the configured auth storage directory across container replacement. Never place it under synchronized `brain-data`. See the [deployment guide](../../packages/brain-cli/docs/deployment-guide.md) and [brain configuration reference](../../packages/brain-cli/docs/brain-yaml-reference.md).

Legacy JSON/JWK auth files are optional manual backups only. `AuthService` never reads or imports them. Generated Drizzle migrations are the only supported database history; unsupported pre-Drizzle development databases fail closed.

## Lifecycle and request ownership

`AuthService` owns complete Promise-based facade calls, including HTTP body parsing and endpoint work. Independent calls remain concurrent. Matching `close()` callers join one barrier, which drains admitted calls and their nested auth operations before stopping supervisors and closing the database. Request failures remain visible to their callers and do not bypass sibling drains. Admitted recovery and maintenance callbacks share the same owner, while new scheduled ticks are skipped once close is requested.

Calls submitted after a close barrier wait for it to settle, then use the existing restartable runtime lifecycle. Detached continuations cannot reuse a completed request's admission. Calling `close()` from inside an active auth operation rejects rather than deadlocking that operation; initiate shutdown from its external owner.

Synchronous metadata access does not admit work. The account-settings backend is a borrowed binding: its registry owner must unbind and drain consumers before closing the service.

## OAuth client registration

The authorization server advertises Client ID Metadata Document (CIMD) support. HTTPS URL client IDs are resolved on authorization, validated against the document's exact `client_id` and `redirect_uris`, cached according to HTTP cache headers, and persisted for code and token exchange. Document fetches reject local/private destinations, validate redirects, time out, and enforce the 5 KiB response limit. CIMD clients are registered as public clients: a document is accepted when it can authenticate with `none`, either as its only `token_endpoint_auth_method` or as an entry in `token_endpoint_auth_methods_supported`.

The deprecated Dynamic Client Registration endpoint remains available at `/register` for compatibility. It accepts `application_type` and enforces its redirect URI constraints when supplied. Dynamically registered credentials are bound to the authorization-server issuer that created them; CIMD URL identifiers remain portable across authorization servers as required by the specification. One network (an IPv4 /24 or IPv6 /64, of the visitor's address as the host resolves it) can register 30 clients a minute, and all networks together 300; past that the answer is 429 with `Retry-After`. A local address, which is that of a proxy `http.proxy` does not name, has only the limit for all networks.

## Cookies

Every cookie this package sets is `HttpOnly`, `SameSite=Lax`, `Secure` and `Path=/` with no `Domain`, and its name starts with `__Host-`. A browser then takes it only from this brain's own host, so a site on a sibling subdomain can neither plant one nor receive it.

- `__Host-brains_auth_session`: the browser session, 12 hours.
- `__Host-brains_brain_sign_in`: ties signing in through another brain to the browser that started it, 10 minutes.
- `__Host-brains_preview`: the preview login, on the preview's own host.
- `__Host-brains_notifications`: this browser's reminders, one year. It cannot sign in.

On plain `http://localhost` the first three drop the prefix and `Secure`, because not every browser takes `Secure` cookies there. `isSecureRequest` decides it from the host the request reached, never from a setting. A deployed brain accepts no unprefixed session cookie; it clears one from before the prefix when a browser sends it to an auth route.

## Failed sign-ins

Anybody can fail to sign in, so what a failure may do is limited (`src/failed-sign-ins.ts`). A failure is a passkey that does not verify, for whatever reason, or a return from another brain that does not sign anyone in.

- **Only failures are counted, after the check.** A passkey saved for this brain signs in whatever failed before, from the attacker's own network and behind an unnamed proxy too. Setup links and returns from another brain that succeed are not touched either. No count is kept per account or per passkey: a stranger could use it up for the owner.
- **Counted:** 30 in ten minutes from one network (an IPv4 /24 or IPv6 /64, of the visitor's address as the host resolves it), and 1,000 from all of them. Past that nothing is written, and a failed passkey is answered 429 with `Retry-After`.
- **Written down:** the first 5 of a day from one network, and the first 20 from all of them, have an entry each in the access log. The others share one entry a day per action, with their `count`. That is at most 20 entries and two shared ones a day, however many requests come.
- **A local address** has only the limits for all networks, in both cases.
- **Asking to sign in** is open to anybody and has no limit, because it leaves nothing behind (`src/sign-in-challenge.ts`). The challenge says itself when it is over, ten minutes after it was given, under a mark made with a key drawn from the brain's signing key. It is written down only when somebody signs in on it, so that it works once, and forgotten when it is over.

## Signing in through another brain

A person can sign in to this brain through another brain they have an account on, with no passkey here. This brain is an OpenID Connect client of that brain, without registration: it serves its client metadata document at `/auth/brain-sign-in/client.json` and its callback at `/auth/brain-sign-in/callback`.

- **Linking.** On the Account page a signed-in person enters the other brain's domain. `POST /auth/brain-sign-in/start` reads that brain's OpenID configuration and answers where to send the browser, with PKCE, a state, a nonce and a cookie that ties the round trip to this browser. The person signs in there and approves. The callback exchanges the code, verifies the ID token against the other brain's JWKS (ES256, issuer, audience, nonce, expiry), revokes the refresh token it was issued, and records a verified `oauth` claim, issuer and subject, on the person. The Account page lists linked brains.
- **Signing in.** The login page's "Sign in with your brain" starts the same round trip signed out. It starts only toward an issuer some person here has linked, refused before any request otherwise. The callback finds the active person who linked that account and starts this brain's ordinary session, so Studio and a Claude `/authorize` continue from it.
- **Coming in with an invitation.** The page a setup link opens offers "Use your brain" beside creating a passkey, to people who were invited or sent a new link, not to the first person of a new brain. The setup link stays the proof that they were reached: it is checked before that brain is asked anything, and again when they come back. Recording the brain, making them active and using up the link are one transaction, so nobody is left active without a way in, or with a brain on an account that never opened. An account another person here holds is refused. After any refusal the link still works, and they can create a passkey.
- **Who can act as whom.** Whoever runs the other brain can sign in here as each person who linked it, with that person's role here, and as nobody else. When that brain is away, sessions and Claude connections already given out go on; a new sign-in needs a passkey here, or a new setup link from an admin.
- **The way back** belongs to the browser that started it. The other brain knows the state, so whoever arrives without the cookie learns nothing of what was started, an invitation's link least of all, and does not use it up. The answer names the brain that gives it (`iss`, RFC 9207); one from another brain than the one asked is refused before its code is sent anywhere.
- **Requests to the other brain** go only to public addresses, through the check CIMD fetches use, never follow redirects, and must stay on that brain's origin. Every refusal is audited as `auth.brain_sign_in.failed` with a reason, within the limits for [failed sign-ins](#failed-sign-ins), and the page offers the passkey.
- **Starting is bounded.** A network (an IPv4 /24 or IPv6 /64, of the visitor's address as the host resolves it) can start 30 sign-ins in ten minutes, and all networks together 1,000; past that the answer is 429 with `Retry-After`. Of the 1,000, only 200 go to networks that started one in those ten minutes already; the other 800 are kept for a network's first start, so a few networks cannot close the button for everyone. A local address has no limit of its own, and as none of its visitors can be known to be new, only the 200. People signed in or invited here are counted apart from strangers on the login page, with 1,000 for all of them together. The other brain's configuration is read once a minute at most, and ten seconds after a failure.
- **As the brain signed in through,** a request asking only `openid` and `profile` from a client named by its metadata document reads "Sign in to <host> as <name>?", with the host from the client id. The approval is remembered per person and client; a later sign-in with a session here passes without asking until the person removes it on their Account page.

- **Removing.** The person removes a linked brain under Account → Security, an admin on the People page. It ends the person's sessions, the one doing it included, their refresh tokens with the access tokens issued under them, authorization codes not yet redeemed, and app passwords. It is one transaction: if any part fails the link stands and can be removed again. A sign-in, app password or Claude connection that finishes at the same moment is refused, because each is written only while the link, session or code behind it still stands. The page then returns to the login. A person keeps at least one passkey or linked brain: the statement that removes either also checks another remains. An admin's revocation of a passkey is not held to that, so a lost or stolen one can always be revoked.
- **The Matrix account there comes along.** The brain signed in through names the person's account on its own homeserver as `matrix_user_id` under the `profile` scope, only once a sign-in through its homeserver proved it. This brain takes it over when the verified ID token's issuer has the same host as the account's server name, and never the brain's own bot; anything else is ignored and audited as `auth.brain_sign_in.matrix_ignored`. It is brought up to date on each sign-in, has the link as its source, and goes with it. An account another person here holds stays theirs, and one linked by hand keeps its own source. `auth:identity-linked` announces a new one by id, without its address.
- **Set up without a passkey.** A brain whose people sign in only through linked brains counts as set up and offers no first-passkey link. `brain auth reset-passkeys` removes linked brains too, so recovery still gets one.

## Subject and permission model

A person is the stable local human subject. An auth user is that person's account facet and carries one role (`admin`, `trusted`, or `public`) and one status (`active`, `invited`, or `suspended`). Anchor identity is independent from permission: Admin does not imply Anchor, and a personal Anchor must remain an active Admin.

Request authorization follows one path:

1. resolve a connected active account first;
2. deny connected inactive or suspended accounts without falling through;
3. otherwise resolve a hashed standalone exact-principal grant from `auth.db`;
4. apply contextual pattern/shared-space rules as explicit request policy; and
5. resolve Anchor identity independently.

Exact grants from `brain.yaml` are first-start bootstrap and explicit recovery input, not a request-time authorization fallback. Reversible channel destinations remain private person claims and are omitted from public responses, model context, logs, invitation attempts, and audit metadata.

Revoking a person's access (all sessions, a role change, suspension, access reinitialization) ends their sessions, then their authorization codes, then their refresh tokens with the access tokens issued under them, and any sign-in with another brain they started. The token exchange does not rely on that cleanup: a code is refused unless its person is active and the session it was approved from was not revoked, checked when the code is consumed and again as the refresh token is written.

A refresh token or authorization code works once. When one comes again, two parties hold it, so the whole connection ends: its newest refresh token and every access token issued under it. Other connections stay. A client whose answer was lost has nothing else to try with, so for a minute after the first use it gets the same new refresh token again, as long as nobody used that one. The brain can give it again because it derives the token from the one it replaces and its own signing key; only hashes are stored. A code counts only when it comes with its own client, redirect URI and PKCE verifier, so somebody who read it in an address bar cannot end a connection.

## Individual read grants

Ordinary invitations can create Public readers. Peer invitations still require Trusted or Admin. Activation verifies the delivery identity but grants no record access. A separate active Admin action grants read access to an active person and one entity instance. Grants, retry receipts and content-free audit events are private to `auth.db`. Studio rechecks the current instance in the entity store; ordinary role-scoped reads never consult these grants.

A grant can also name a people group instead of a person. Groups, their members and group grants are private to `auth.db` as well. Membership is read at each access, never copied into grants: a person reads a group's records while they are an active member, from the moment they are added until they are removed or the group is deleted. A person named directly and through a group has one grant per record, their own first. What a member holds through a group is identified per stay in the group, so leaving and rejoining never revives private chat answers from the earlier stay.

Only the transaction that creates a grant triggers a private notice after commit. A group grant notifies each current member once; adding a member later sends no notice. Delivery rechecks the account, grant, instance and verified destination and uses the grant ID for deduplication. There is no default recipient, automatic resend or rollback on delivery failure. See [Studio sharing](../../plugins/studio/README.md#share-a-note-file-or-reference-page).

## Channel identities

A channel is an explicitly registered, app-scoped type owned by exactly one message-interface plugin. This is an operator decision; revising it requires operator sign-off.

- **Descriptors and providers are separate registrations**, both owned by the channel's interface. A descriptor is browser-safe metadata: display name, subject label and subject pattern. A delivery provider is keyed by channel type, has dynamic availability, and performs sends. One interface may register several descriptors: `interfaces/chat` registers `discord` and `slack`.
- **Identity types are validated text.** A type is valid if it is a reserved auth or credential kind (`passkey`, `oauth`, `did`, `a2a`, `mcp`) or a finalized registered channel type. Every write path rejects any other type, so an uninstalled or misspelled channel cannot create a dangling grant. An identity store used without a channel registry accepts only the legacy `email` and `discord` channel types.
- **Connecting a channel is a per-person Admin action.** The Admin People workspace attaches a channel identity to a person, validated against the descriptor's subject pattern and audited as `auth.identity.attached` or `auth.identity.detached`. The person's role then governs messages from that channel subject. An Admin attaching a channel ID vouches for it: Admin-asserted identities are authoritative for role resolution.
- **Lookup subjects stay hashed; deliverable subjects stay private.** Lookup uses `normalizeIdentityKey` and `hashIdentityKey`. A raw deliverable destination may persist only on its private person claim, never in invitation attempts, audit metadata, logs, model context, public cards or broad roster projections.
- **Automatic and manual delivery are explicit modes.** Automatic delivery requires a registered, currently available provider, checked outside the auth transaction just before account creation, and fails before creation when absent. Manual delivery is never an implicit fallback: it requires a descriptor that allows it, an active Admin, same-origin explicit confirmation, a current unconsumed token and a content-free audit event.
- **Outbound-only interfaces are first-class.** A message interface does not require a listener, daemon or conversation ingestion; `interfaces/email` owns the `email` channel and only sends.

Self-service channel connection, where a person proves their own channel, is not implemented.

## Invitations and setup

Invitations and provider attempts are durable, separate rows. Account creation is transactionally idempotent; provider work occurs outside the transaction. Automatic delivery requires an available registered channel provider. Explicit manual delivery stays pending until an active Admin confirms it. Resend rotates the setup token, cancellation is terminal, and only provider acceptance or audited manual confirmation makes the current delivery claimable.

The global first-passkey setup flow is single-use. Registering a passkey establishes the account session; setup is suppressed once an active passkey exists.

## Recovery

Two destructive or deliberate local recovery commands operate directly on `auth.db`:

- `brain auth reset-passkeys --yes` clears passkeys and active authentication/setup state while preserving users, non-passkey identities, OAuth clients, and signing keys;
- `brain auth reinitialize-access --yes` reapplies exact bootstrap grants and Anchor bindings from configuration.

`brain restore` instead calls `@brains/auth-service/restore` on the verified private copy, without starting the runtime. A single transaction revokes sessions, browser notification bindings, Drive app passwords and refresh tokens, invalidates setup links, challenges and authorization codes, and retires the OAuth signing key in favor of a new one. The same transaction marks unfinished invitations and delivery attempts failed (`delivery_unconfirmed_after_restore`) so the interruption supervisor cannot issue replacement links. An Admin can review and resend one invitation at a time. It keeps the separate A2A identity, people, passkeys and client registrations. This does not reconcile changes to durable trust since capture.

See the [CLI reference](../../packages/brain-cli/docs/cli-reference.md) for flags and operational cautions.

## Implementation map

- [`runtime-db.ts`](./src/runtime-db.ts) — database lifecycle, permissions, pragmas, replicas, and migrations
- [`runtime-schema.ts`](./src/runtime-schema.ts) — canonical Drizzle tables and constraints
- [`principal-service.ts`](./src/principal-service.ts) — bearer and interface-principal resolution
- [`user-management-service.ts`](./src/user-management-service.ts) — role/status and Admin/Anchor invariants
- [`invitation-service.ts`](./src/invitation-service.ts) — invitation transactions and lifecycle
- [`auth-request-router.ts`](./src/auth-request-router.ts) — OAuth, WebAuthn, setup, Admin, and Account route dispatch
- [`brain-sign-in.ts`](./src/brain-sign-in.ts) — signing in through another brain: client metadata, round trip and ID token verification
- [`sign-in-approval-store.ts`](./src/sign-in-approval-store.ts) — sign-ins this brain approved for another brain
- [`public-destination.ts`](./src/public-destination.ts) — the public-address check for every fetch a visitor can direct
- [`auth-operation-scope.ts`](./src/auth-operation-scope.ts) — concurrent facade-operation ownership and shutdown admission barriers
- [`test/`](./test/) — database, clean-cutover, authorization, endpoint, invitation, and recovery coverage
