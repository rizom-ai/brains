# Operator runtime database

## Status

In progress, demand-gated. Hosted auth state persists: deploy templates mount
`/opt/brain-runtime:/app/data`, where auth's default `./data/auth` lands, and
`REQUIRED_DEPLOY_MOUNTS` in `shared/deploy-support` rejects a deploy file without it. The
predeploy backup snapshots `auth.db`. What remains is the shell-level operator DB contract,
which waits for a second durable consumer; auth is the only one. The separate ephemeral
operational tier already ships as `shell/runtime-state`; this plan does not duplicate it.
This plan owns the persisted, private database needed for identity and security state whose loss would cause
a lockout or security incident. The shipped auth schema, lifecycle, and clean-cutover
behavior are documented in the [`auth-service` implementation guide](../../shell/auth-service/README.md).

## Goal

Establish one deployment-safe, backed-up database boundary for credentials, sessions,
tokens, identity bindings, and audit state. It must live under the canonical runtime data
root, never under `brain-data`, and must not share a physical store with disposable
operational state.

The existing `shell/runtime-state` service remains the home for recoverable, secret-free
state such as chat subscriptions, playbook runs, and delivery dedupe. The two tiers may
share engineering patterns, but not lifecycle or storage.

## Source of truth

This plan owns the durable storage boundary, storage-root/deploy persistence contract,
backup/restore expectations, and operator DB lifecycle. It intentionally does not own
auth table schemas or multi-user behavior:

- auth schema, generated migrations, and clean-cutover behavior live in [`shell/auth-service`](../../shell/auth-service/README.md)
- roles, permissions, People UX, and runtime user behavior shipped in [`shell/auth-service`](../../shell/auth-service/README.md)

## Scope

The operator DB is for durable operator/security state, not durable user-authored content and not disposable operational state. Initial candidates:

- auth/passkey/OAuth runtime stores
- operator sessions, approval tokens, refresh tokens
- identity bindings (e.g. `discord:<id>` → user)
- future operator audit events and delivery history

Owned by the runtime state store (`shell/runtime-state`) (ephemeral tier, not here):

- chat thread subscriptions
- playbook run state: runs, typed evidence rows, gate verdicts
- notification / setup-email delivery dedupe records

Out of scope for the first pass:

- replacing entity/content storage
- multi-tenant shared database design
- analytics/event warehousing
- large migration tooling beyond current deployed stores

## Proposed direction

Use a small SQLite/libSQL-backed database owned by the app runtime and located under the existing runtime data directory. Expose it through a narrow shell-level service, for example `operatorRuntimeStore`, instead of letting every plugin open its own database.

The storage path must be explicit and deployment-safe. Today the main shell databases follow `XDG_DATA_HOME` and land under `/data` in containers, while auth-service defaults to the relative path `./data/auth`, which becomes `/app/data/auth` under the Docker `WORKDIR`. Hosted deploys persist both roots, so auth state survives a deploy, but the brain still has two storage roots. The operator runtime DB service ends that ambiguity by owning the path.

Suggested properties:

- private by default; never synced to Git or content directories
- stored under the runtime data root, preferably `XDG_DATA_HOME`, not under `brain-data`
- mounted persistently by every hosted deploy template before any passkey/user onboarding flow is enabled
- schema-versioned with simple migrations
- safe for secrets and token-adjacent metadata
- usable by service plugins without depending on concrete DB details
- easy to swap to remote/libSQL later for hosted multi-instance deployments

### Plugin-facing store

Plugins consume this service through a narrow, namespaced handle rather than a raw database. The precedent already in the tree is `RuntimeUploadRegistry` / `RuntimeUploadStore` (`shell/plugins/src/service/upload-registry.ts`), which hands each plugin a namespaced runtime store rooted under the shell `dataDir`. Generalize that shape:

- the shell owns the single libSQL connection, schema migrations, file permissions, and cross-process write safety
- a plugin declares a typed store (its own tables/rows) and receives CRUD against it through plugin context, which already exposes `dataDir` (`shell/plugins/src/base/context.ts`)
- a plugin never opens a database, never ships a migration, and never resolves its own `./data/<plugin>` path

This is the "shell-owned runtime persistence" the onboarding plan defers to. The relative-path default footgun lives in auth-service (`./data/auth`), a plugin-relative root that resolves under the Docker `WORKDIR` instead of the canonical `dataDir`. The service closes that footgun by owning the path.

The same plugin-facing shape is shared by the runtime state store (`shell/runtime-state`); the difference is the physical store and tier, not the interface. Playbook runs already prove that shape: as an **ephemeral-tier** consumer they consume the namespaced runtime-state store (`plugins/playbooks/src/run-store.ts`), not this operator plane. Auth is the current durable-tier implementation: its private Drizzle/libSQL `auth.db` replaced runtime JSON/JWK reads through a clean cutover and remains isolated from content and disposable operational state.

## Incremental path

Built: hosted deploys persist `/app/data`, and the deploy-support tests guard that mount; auth's runtime state, audit, invitation-delivery history and setup-email delivery claims (`setup_tokens`) live in the private generated-migration `auth.db`. Auth's default root has not moved to `XDG_DATA_HOME`.

Remaining:

1. Define the operator DB service contract and ownership boundary in shell/app or a shared shell package, once another durable security domain has a concrete owner.
2. Move auth-service's default storage root under the shell `dataDir` when that service takes over the path.

## Compatibility and migration notes

Existing hosted installs may already have `auth.db` under `/app/data/auth` or another configured storage directory. Any future storage-root change must avoid silently resetting passkeys:

- detect the configured auth database before changing the default storage root
- move or restore `auth.db` only while the brain is stopped; never reconstruct it from legacy JSON/JWK files
- preserve private directory/database permissions
- make reset/destructive recovery explicit through `brain auth reset-passkeys --yes`, never an accidental side effect of deploy
- verify after deploy with `brains-ops verify-user` and, where needed, an auth-state-specific check that does not expose secrets

## Resolved decisions

- Use the repo's existing Drizzle/libSQL pattern for runtime SQLite/libSQL storage, following `shell/entity-service` and `shell/job-queue`. Do not introduce Bun SQLite as a second DB stack.
- Plugins consume the runtime-state service; they do not own DB infrastructure. No plugin-private SQLite, no per-plugin migration packaging, no plugin-relative `./data/<plugin>` storage root. Stores resolve under the shell `dataDir` (XDG_DATA_HOME) so they land on the canonical persisted volume, not an accidental `/app/data/...`.
- A persistence need is not a reason to promote a plugin into shell. The storage primitive is shell; the domain logic stays in the plugin. Playbooks needing durable runs pulls the runtime-state store into shell and leaves the plugin where it is.

## Open questions

- The predeploy backup snapshots `auth.db`, and auth can sync it to a private remote libSQL primary as an embedded replica. What restore procedure and retention does hosted operator state need beyond that?
- Which data must be encrypted at rest versus protected by host/filesystem permissions?
- Do we need cross-process locking now, or only when hosted deployments become multi-instance?

## Resolved: store layout by tier

The earlier open question — "one shared runtime-state DB file, or one per consumer?" — is resolved by splitting on tier rather than per consumer:

- **Durable operator/security tier (this plan):** its own private file (e.g. `auth`/operator DB), strict permissions, backed up. Auth's isolation requirement is satisfied by the tier boundary.
- **Ephemeral operational tier:** a single shared the runtime state store (`shell/runtime-state`) file with per-consumer table namespaces (chat subscriptions, playbook runs, dedupe). No per-consumer files; they share a profile (tiny, secret-free, disposable).
- **Already-separate by scale/lifecycle:** `brain-jobs.db` (job queue) and `embeddings.db` stay their own files; they are not folded into either tier.

## Related plans

- `shell/runtime-state` — the shipped ephemeral operational tier this plan is deliberately not part of
- [`shell/auth-service` implementation guide](../../shell/auth-service/README.md) — the shipped multi-user and permission model
