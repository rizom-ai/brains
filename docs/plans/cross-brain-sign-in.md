# Plan: Sign In Across Brains

## Status

Phases 1 and 2 are built. A person links their brain on the Account page, which brings their Matrix account there along, and signs in through it from the login page; the brain signed in through asks by host and remembers the approval. They or an admin remove the link, which ends all their access here. Phase 3 is not built.

A person who belongs to several brains signs in to each of them with one identity: their account on a brain they chose. Brain B accepts a sign-in through brain A for a person who linked their A account to their B account. Studio, the drive and Claude all start from that sign-in, so the person needs no passkey on B.

## Context

Each brain keeps its own passkeys. A person in three brains has three passkeys, three setup links to open and three places to lose access. Sign-in reaches every surface through one session:

- **Studio** and the dashboard use the `__Host-brains_auth_session` cookie (`shell/auth-service/src/session-store.ts`, 12 hours; `brains_auth_session` on plain `http://localhost`), created by a passkey sign-in on `/login` (`shell/auth-service/src/webauthn-endpoints.ts`). Studio sends signed-out people to `/login` (`plugins/studio/src/editor-routes.ts`).
- **Claude (MCP)** connects with OAuth. `/authorize` needs a session and answers without one with the same login page (`unauthorizedHtmlResponse` in `shell/auth-service/src/pages.ts`). The access token's `sub` is the person's local user id; MCP requires the `mcp` scope (`interfaces/mcp/src/mcp-interface.ts`). Refresh tokens last 30 days (`shell/auth-service/src/refresh-token-store.ts`).
- **The drive** takes app passwords only: mount clients send HTTP Basic, nothing else (`plugins/webdav/README.md`, `shell/auth-service/src/app-password-store.ts`). A person creates one in Studio under Account → Drive, so it needs a session first. It lasts a year.

So one change, a second way to start a session, covers all three.

The same principle as Matrix identity in [matrix-server](../../plugins/matrix-server/README.md) applies. One rizom.ai sign-in server would give everyone one identity, but whoever runs it could act as everyone. Instead a person signs in through:

- **their own brain**, when they have one;
- **their first team brain**, the default for people without a personal brain; or
- **any brain they already have an account on.**

## Design

The signing brain is an OpenID Connect provider for the other brain, as it already is for its own Matrix homeserver (`plugins/matrix-server/src/plugin.ts`). Brain B becomes an OpenID Connect client of any brain a person names.

- **B is a client without registration.** A resolves HTTPS client ids from a client metadata document (CIMD, `shell/auth-service/src/client-metadata-document.ts`) and accepts public clients using PKCE. B serves its own document at a fixed path in auth-service, with its callback as the only redirect URI. No secret is exchanged, and no operator of A sets anything up.
- **A linked brain is an identity claim.** B records the person's A account as an `oauth` claim: issuer A, subject the person's user id on A. The claim type, the `issuer` column and the `oauth:<issuer>:<subject>` lookup key already exist (`shell/auth-service/src/identity-store.ts`, `shell/auth-service/src/runtime-schema.ts`); nothing writes them yet. Evidence is `provider` with `verified`, like a Matrix sign-in records today (`recordSignInIdentity` in `shell/auth-service/src/auth-runtime.ts`).
- **Linking is the sign-in round trip.** Signed in to B, a person enters A's domain on the Account page. B reads A's `/.well-known/openid-configuration`, sends the person to A's `/authorize` with `openid profile`, PKCE, `state` and `nonce`. The person signs in on A with A's passkey and approves. B exchanges the code, verifies the ID token against A's `/.well-known/jwks.json` (ES256, `iss`, `aud` = B's client id, `nonce`, `exp`, with `jose` as `shell/auth-service/src/token-verifier.ts` already does), and records the claim on the signed-in person. B then revokes the refresh token A issued with it (A's `/revoke`); the access token, a signed token A cannot revoke, lapses within 15 minutes. B keeps nothing from A but the claim.
- **Sign-in is the same round trip, signed out.** The login page gains "Sign in with your brain" and a domain field. The callback looks up the claim (`resolveIdentityAccess`, `shell/auth-service/src/principal-service.ts`) and creates B's ordinary session for that person. Their role and status on B govern what follows, as for a passkey sign-in.
- **Claude and the drive follow.** Because `/authorize` serves the same login page, a Claude connection to B can start with a brain sign-in; the tokens Claude receives are B's. The drive keeps per-brain app passwords, since mount clients cannot follow a sign-in redirect; a person creates one after signing in through A.
- **A says what is happening.** A's consent page today reads "Authorize <client name>? … is requesting access to this brain", with the name the client declares. For a request asking only `openid` and `profile`, it says "Sign in to <B's host> as <your name>?", taking the host from the client id, never from the declared name.
- **B fetches only public addresses.** Discovery, token and JWKS requests to A pass the same public-destination check as CIMD fetches. A signed-out sign-in starts only toward an issuer some person on B has linked, so the login page cannot make B fetch arbitrary hosts.
- **Humans and brains stay distinct actors.** The linked identity is the person's account on A, not A's domain identity. A's standing as a peer of B (A2A, `agent_set_standing`) neither grants nor requires anything here, and actions remain attributed to the person on B. This keeps decision 5 of [identity-and-trust.md](../architecture/identity-and-trust.md).

### The sign-in flow and its failures

1. The person opens Studio on B, or Claude opens B's `/authorize`, and gets B's login page.
2. They choose "Sign in with your brain" and enter A's domain.
   - No person on B has linked A: B says no account here is linked to that brain, and offers the passkey.
3. B fetches A's configuration and sends the person to A.
   - A does not answer, or its configuration is invalid: B says A could not be reached and offers the passkey.
4. On A, the person signs in with A's passkey if they have no session there, and approves.
   - They decline, or A refuses (suspended on A, unknown client): A redirects back with an error, and B shows it with the passkey offer.
5. B exchanges the code and verifies the ID token.
   - Wrong `state`, `nonce`, issuer, audience or signature, or an expired token: B refuses and records an audit event.
6. B looks up `oauth:<A>:<sub>`.
   - No claim, or the claim was removed: B says this A account is not linked here.
   - The person on B is invited or suspended: refused, as for a passkey.
7. B creates a session and continues to where the person was going: Studio, or Claude's consent page on B.

## Who can act as whom

Whoever runs brain A can sign in to brain B as every person on A who linked A to their B account, with that person's role on B. That is the person's own brain, a team brain they are in, or another brain they chose, and its operator: a host running A has A's signing key and database. Nobody else gains anything; B's operator could already act as everyone on B. No central party can sign in anywhere.

## When A is down or gone

- A sign-in through A fails while A is down. What B already issued keeps working: an open session for up to 12 hours, a Claude connection for up to 30 days of refresh, an app password for a year.
- A person can add a passkey on B from the Account page at any time (`shell/auth-service/src/account-service.ts`) and use it when A is unreachable.
- With neither, an admin of B sends a replacement setup link, as the login page already says.
- A brain that moves to a new domain has a new issuer. Its people link the new domain on each brain, then remove the old link.

## Revocation

- **On B, the person** removes a linked brain on the Account page. **An admin** removes it on the People page, which already handles any identity (`detachIdentity` in `shell/auth-service/src/administration-service.ts`). Either way, removal ends all of the person's sessions on B, their Claude connections (`revokeGrants`, `shell/auth-service/src/user-management-service.ts`) and their app passwords, so anything started through A ends with the link.
- **A person keeps one way in.** The last passkey cannot be removed today (`shell/auth-service/src/credential-store.ts`); that rule becomes "a person keeps at least one passkey or linked brain".
- **On A,** suspending the person or removing their account makes A refuse the next sign-in. A cannot reach into B: what B already issued runs out as above, or B's admin suspends the person.

## Relation to Matrix identity

The linked brain and a Matrix account are separate claims on the same person, each verified by its own sign-in. Linking A brings the person's Matrix account on A along, so one approval links both; an account on a server that is no linked brain still takes the one-time link Matrix sends from the Account page. Both trust the same party, the brain the person chose, so the impersonation statement is the same for both: A's operator can act as the person in B's chat and in B's Studio.

## What already works

- **Every brain is an OpenID Connect provider** with discovery, JWKS, ID tokens and `/userinfo` (`shell/auth-service/src/oauth-endpoints.ts`, `shell/auth-service/src/auth-request-router.ts`). The ID token's `sub` is the person's stable user id; `profile` adds `name` and `preferred_username`.
- **Clients without registration** through CIMD, with public-destination checks, redirect validation, a size limit and caching (`shell/auth-service/src/client-metadata-document.ts`).
- **Issuer-keyed identity claims** with evidence and revocation (`shell/auth-service/src/identity-store.ts`, `shell/auth-service/src/runtime-schema.ts`).
- **A sign-in recording a verified identity**, for the Matrix homeserver (`recordSignInIdentity`, `shell/auth-service/src/auth-runtime.ts`).
- **Sessions and grants** shared by Studio, Claude's `/authorize` and app-password creation (`shell/auth-service/src/session-store.ts`, `shell/auth-service/src/oauth-endpoints.ts`, `shell/auth-service/src/account-endpoints.ts`).
- **Removal ending a person's grants** (`detachIdentity`, `revokeGrants`).
- **Invitations that verify a delivery channel** before setup completes (`shell/auth-service/src/targeted-setup-service.ts`).

## Phases

### 1. Link your brain and sign in through it

B serves its client metadata document and a callback. On the Account page a signed-in person links a brain by domain; on the login page they sign in through it. A's consent page says "Sign in to <host> as <name>?" for sign-in-only requests, and remembers the approval per person and client; the Account page on A lists remembered approvals and removes them. Linked brains are listed on the Account page with their domain. The identity map in `identity-and-trust.md` and the auth-service README gain the brain sign-in.

Tests first: with A and B as two auth-service instances over an injected fetch, linking records a verified `oauth` claim with A's issuer and subject; a signed-out sign-in through A creates a session for that person; a Claude `/authorize` round trip completes from that session; a wrong `state`, `nonce`, audience, issuer or signature is refused; an unlinked issuer is refused before any fetch; a private address is never fetched; the refresh token A issued is revoked after the exchange; a second sign-in through A with a session there needs no approval, and none after the approval is removed.

### 2. Remove a linked brain

The person removes a linked brain on the Account page, the admin on the People page. Removal ends the person's sessions, Claude connections and app passwords. The last passkey or linked brain cannot be removed. An admin's revocation of a passkey stays unconditional, so a stolen one can always go.

Linking A, and each later sign-in through it, also links the person's Matrix account on A. A names it as `matrix_user_id` under the `profile` scope once its homeserver has proved it; B takes it only when its server name is A's host. It goes with the link, unless the person also linked it by hand.

Tests first: after removal, a sign-in through that brain is refused and the person's sessions, refresh tokens and app passwords are gone; removing the only remaining way in is refused; a passkey can be removed while a linked brain remains; a Matrix account A does not run is ignored; one another person holds stays theirs; one linked by hand survives the removal.

### 3. Join a brain through your brain

An invitation's setup page offers "Use your brain" beside creating a passkey. The setup link still proves the delivery channel; the round trip then records the linked brain and completes the setup with no passkey on B.

Tests first: completing setup through a brain activates the invited person with a verified `oauth` claim and a session; an expired, cancelled or reused setup link refuses before the round trip; an A account already linked to another person on B is refused.

Moving to a personal brain is phases 1 and 2 on each brain: link the personal brain, then remove the team brain you signed in through before.

## Decisions

- **A remembers an approval** per person and client after the first one, listed and removable on A's Account page. Later sign-ins through A need no approval while the person has a session on A.
- **Removing a linked brain revokes app passwords** with the sessions and Claude connections, so nothing created by whoever held A outlives the link.
- **B accepts sign-ins through any brain**, not only its peers. The person chose A; B's admin sees each linked brain on the People page and can remove it. Matrix linking accepts any homeserver on the same grounds.
- **Signing in through A also links the person's Matrix account on A**, in phase 2. It replaces Matrix's one-time link for accounts on the signing brain.

## Not in this plan

- **A personal brain vouching for its owner** without the person signing in. It needs the peer to sign a statement about its owner.
- **Drive sign-in without an app password.** Mount clients speak HTTP Basic only.
- **Sign-in through providers that are not brains**, such as Google or GitHub. The flow would fit, but no brain needs it yet.
- **One session across brains.** Each brain issues and ends its own sessions; a sign-out on one does not sign out the others.
