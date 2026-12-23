# Plan: LinkedIn publishing connection

## Status

Proposed. Nothing built.

Today a brain publishes social posts to LinkedIn with a static `plugins.social-media.linkedin.accessToken`, usually `${LINKEDIN_ACCESS_TOKEN}` from Bitwarden. LinkedIn member tokens expire after 60 days. When one does, publishing fails with `EXPIRED_ACCESS_TOKEN`, and nobody notices until a post does not appear. Renewing takes the LinkedIn developer portal's token generator, a Bitwarden edit and a redeploy (yeehaa.io, 2026-12-03).

## Context

- **No refresh for standard apps.** The "Share on LinkedIn" product (`w_member_social`) issues 60-day access tokens and no refresh token. LinkedIn issues programmatic refresh tokens (365 days) only to approved partner apps, such as those on the Community Management API. A new token needs the member's browser consent. LinkedIn skips the consent screen and redirects straight back only while the member is signed in to LinkedIn and the current token has not expired; after expiry the member sees the consent screen again.
- **`social-media` is a declarative entity package.** `configure` reads `config.linkedin` once at startup and wires a publish provider only when `accessToken` is set (`entities/social-media/src/index.ts`). The token cannot change without a restart. `linkedinConfigSchema.refreshToken` exists but nothing reads it.
- **The connect flow exists for import.** `plugins/linkedin-import` has the authorization-code flow (`lib/linkedin-oauth.ts`), the encrypted per-account store (`lib/linkedin-connection.ts`, account settings, `BRAIN_ENCRYPTION_KEY`), Anchor-only start, callback and broker-return routes (`oauth-routes.ts`) and a Studio workspace. It is fixed to the `r_dma_portability_3rd_party` scope. The `oauth-broker` plugin brokers the same flow for brains without their own LinkedIn app.
- **One app cannot hold both connections.** Publishing needs `openid profile w_member_social`; import needs `r_dma_portability_3rd_party`. LinkedIn invalidates all of a member's earlier tokens for an app when that app requests a different scope set, so two connections on one app would revoke each other. Publishing uses its own LinkedIn app.

## Goal

The Anchor connects LinkedIn for publishing from Studio with one click. The brain publishes with the stored token, without a restart. Before the token expires, the Anchor is told, with a link that renews it in one click. A post that fails on an expired token says so, and publishes once the Anchor reconnects. No Bitwarden edit and no redeploy.

## Non-goals

- **Unattended renewal.** Standard apps get no refresh tokens. The plan shortens renewal to one click and makes it visible; it does not remove it.
- **The Community Management API's refresh tokens.** They would save one click every 60 days on brains whose app has that product.
- **Other platforms.** The connection is LinkedIn's. Provider-neutral pieces stay where the broker already keeps them.
- **Merging the import and publishing connections.** They differ in scope and app. Sharing code, not tokens.

## Decisions

- **An Admin enters the LinkedIn app in Studio.** Its client ID, secret and optional page number are a shared connection under Brain → Connections, encrypted on the brain. Nothing about it is in `brain.yaml`, the environment or the fleet's secrets. For the Anchor, saving it leads straight to LinkedIn's consent, which is what checks the credentials. The agent can hand out a link to the form with the client ID and page number filled in, never the secret.
- **An organization's page is a setting of that app.** With a page number, consent asks for `w_organization_social`, on an app with the Community Management API, and the token answer names the organization the post goes out as. A token counts only for the app and page it was issued for.
- **A service plugin owns the connection.** `social-media` is a declarative entity package and registers no routes, account settings or workspaces. A small service plugin in the `publishing` bundle owns the connection and hands `social-media` the token resolver.
- **Share the OAuth mechanics, not the token.** Move the authorization-code client, the account-settings store and the route builder out of `linkedin-import` into a shared LinkedIn module, parameterized by scope set and settings id. `linkedin-import` keeps `r_dma_portability_3rd_party`; publishing uses `openid profile w_member_social` on its own LinkedIn app. Each stores its own token under its own account-settings definition.
- **The token belongs to the Anchor.** Posts publish as the member who consented. Like import, only the Anchor connects, and the token is kept encrypted in the Anchor's account settings. It never reaches the browser.
- **The connection replaces the static token.** `linkedin.accessToken`, the unused `linkedin.refreshToken` and `linkedin.organizationId` are removed once the connection ships. Tests inject a token resolver.
- **Resolve the token at publish time.** The LinkedIn publish provider receives a token resolver instead of a static token, so a new connection applies to the next publish without a restart. The provider is wired when LinkedIn publishing is configured, connected or not; an unconnected brain fails a publish with "LinkedIn is not connected" instead of having no provider.
- **Name expiry as such.** Scheduled publishing is at-most-once: a failed post becomes `failed`, with the error in its metadata, and is not retried (`plugins/content-pipeline/src/retry-tracker.ts`); Studio's **Retry** moves it back to `queued`. A `401` with `EXPIRED_ACCESS_TOKEN` or `REVOKED_ACCESS_TOKEN` fails the publish with "LinkedIn connection expired: reconnect in Studio" and a failure code, `{ code: "connection-expired", connection: "linkedin" }`, which the pipeline stores beside the error and `publishFailedPayloadSchema` carries.
- **Re-queue on reconnect.** Saving a connection broadcasts a shared channel in `shared/contracts/src/message-channels.ts` naming the connection. `content-pipeline` answers by re-queuing every `failed` post whose code is `connection-expired` for that connection, the same move as **Retry**. Posts that failed for any other reason wait for a manual retry.
- **Warn before expiry.** Store `expiresAt` from the token response. A daily check registered with `context.recurringChecks` alerts the Anchor seven days before expiry and on expiry, with the reconnect link. Its alerts go out through `notifications`; the dedupe key names the threshold and the token's expiry, so each alert is sent once. Reconnecting before expiry skips LinkedIn's consent screen. Studio's LinkedIn workspace shows the connected member, the expiry date and **Reconnect**.
- **Broker second.** Direct mode first (the instance's own LinkedIn app). Then a second broker provider for the publishing scopes, so brains without their own app connect through the central broker, as import does.

## Phases

1. **Walking skeleton.** Direct mode end to end: the Anchor clicks Connect in Studio (Publish → Publishing → LinkedIn), consents to `openid profile w_member_social`, and the next scheduled post publishes with the stored token, without a restart. This takes the service plugin with Anchor-only start and callback routes, the token in the Anchor's account settings, and the social-media LinkedIn client reading it through a resolver at publish time. Config takes the publishing LinkedIn app (`clientId`, `clientSecret`, `redirectUri`). Extract from `linkedin-import` what this reuses (the authorization-code client, the account-settings store and the route builder, with scope and settings id as parameters); `linkedin-import` moves onto them with its tests green.
2. **Expiry and reconnect.** Expired and revoked tokens fail with the code described above; Studio shows the member's name, the expiry, Reconnect and Disconnect; reconnecting re-queues the posts that failed on expiry.
3. **Expiry notice.** The daily recurring check, seven days before and on expiry.
4. **Broker.** A broker provider for the publishing scopes; the publishing connection gains a `broker` mode like `linkedin-import`'s.
5. **Docs and rollout.** `docs/publishing-integrations.md`, the social-media README and `brain-yaml-reference.md`. Create yeehaa.io's publishing LinkedIn app, connect it, remove `accessToken`, `refreshToken` and `organizationId` from the config schema and the client's organization path, and drop `LINKEDIN_ACCESS_TOKEN`.

## Validation

- Unit: resolver reads the stored token per publish; expired and revoked responses store `connection-expired`; reconnecting re-queues those posts and no others; the recurring check notifies once per threshold.
- Route tests as for `linkedin-import`: Anchor-only start, single-use state bound to the session, token never in a response.
- On a test app: connect, publish a post, revoke the app on LinkedIn, see the reconnect failure and notice, reconnect, see the failed post re-queued and published, all without a restart.
