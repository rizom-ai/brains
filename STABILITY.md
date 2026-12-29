# Stability Policy

`brains` is in the **0.x** series.

That means:

- breaking changes can land in minor releases
- patch releases should be fixes or additive changes
- the project will document important migrations when stable surfaces change

This is the canonical stability policy for the CLI, runtime and public authoring packages. It describes what is stable enough to build against today and what may change before `1.0`.

## Stable surface

### `brain.yaml` top-level schema

The documented top-level shape in [packages/brain-cli/docs/brain-yaml-reference.md](packages/brain-cli/docs/brain-yaml-reference.md) is the main stable configuration surface.

That includes fields such as:

- `brain`
- `site`
- `name`
- `logLevel`
- `logFile`
- `port` and `http`
- `domain`
- `database`
- `model` and `embedding.enabled`
- `bundleContract` and `bundles`
- `mode`
- `add` / `remove`
- `admins` / `anchors` / `trusted`
- `plugins`
- `permissions`

Plugin-specific schemas under `plugins.*` are owned by the plugin that defines them.

### System tool names

The canonical entity/runtime tools are stable:

- `system_create` for supplied content
- `system_generate` for generation requests
- `system_update`
- `system_delete`
- `system_get`
- `system_list`
- `system_search`
- `system_status`
- `system_job_status` for a `jobId`, a `batchId`, or active work if neither is supplied
- `system_analytics`

If these tools change in a breaking way, the release notes should call it out explicitly.

### HTTP and MCP clients

A brain hosting HTTP uses one listener (`port`, default `8080`). Enabled routes such as `/mcp`, `/a2a` and `/studio` share it. For stdio, the client launches `brain start` in the instance directory with `plugins.mcp.transport: stdio` in `brain.yaml`. See [Interface Setup](docs/interface-setup.md) for transport and authentication details.

Basic MCP exposes only `chat` and `confirm`, even to Admins. Debug mode adds direct tools, resources, templates and prompts for Admins only. Other authenticated callers retain basic access. Discover names, input schemas and output schemas with `tools/list`; the inventory depends on the bundles and caller. Agent-only fields and intermediate calls are not client contracts.

For `tools/call`, check `isError` first. Protocol and argument errors can be text-only. Brain handler responses use the same envelope in `structuredContent` and JSON text:

- `success: true`: read `data`. A job or batch ID means accepted, not completed.
- `success: false`: `isError` is true. Read `error` and optional `code`; don't parse message wording.
- `needsConfirmation: true`: show the user `summary` and any `preview`. For `chat` or `confirm`, review the first request and each entry of the optional `additionalConfirmations` array separately. Call `confirm` for each decision with that request's `args.approvalId`, `args.conversationId` and the user's `confirmed` boolean. For a direct debug tool, only after approval call that same tool with the returned `args` unchanged.

A resolved decision reports `data.approvalState` (`approved` or `cancelled`), or top-level `approvalState` if the same reply requests a follow-up decision. Approval does not imply a queued job has completed. `approval_expired` (missing or expired), `approval_waiting` (not resolved) and `approval_failed` (execution failed) are errors, not confirmations of a write.

Treat conversation IDs as opaque. A conversational success returns `data.text` and `data.conversationId`, optionally `data.readYourWrites`. Clients should tolerate additional optional fields.

### MCP resource URI scheme

The URI families exposed by built-in MCP resources in Admin debug mode are stable:

- `entity://types`
- `entity://{type}`
- `entity://{type}/{id}`
- `brain://identity`
- `brain://profile`
- `brain://status`

### Entity markdown contract

The base entity includes `id`, `entityType`, `created` and `updated`. Do not assume those fields appear in every file. The type's schema and codec define its stored fields. In a Markdown document, `---` delimits YAML frontmatter, followed by the body. A body supplied on its own is content, even if it begins with a YAML example. See the [stored format contract](docs/external-plugin-authoring.md#the-stored-format).

### CLI command names

The documented `brain` command names are stable:

- `brain init`
- `brain cert:bootstrap`
- `brain start`
- `brain chat`
- `brain eval`
- `brain config migrate`
- `brain diagnostics`
- `brain pin`
- `brain tool`
- `brain help`
- `brain version`

Documented remote invocation via `--remote <url>` is also part of the stable CLI surface. It selects a server for remote help and brain-specific commands, not local commands such as `brain start` or `brain tool`. See the [CLI reference](packages/brain-cli/docs/cli-reference.md).

### Brain-definition surface

The exported `BrainDefinition`, `defineBrain()`, `defineBundle()` and `use()` contracts cover ordered catalogs, bundles, identity and site defaults, instructions, permissions and eval-disable declarations. An external package default-exports a declarative definition and declares a compatible `@rizom/brain` peer range. Definitions configure imports through `use()`; `brain.yaml` selects bundles and supplies instance settings, not factories.

The [public authoring ledger](docs/public-release/AUTHORING_API_0.2.md) lists the patch-stable symbols for the eight authoring entrypoints. See the [alpha migration guide](docs/public-release/AUTHORING_0.2_MIGRATION.md) for retired APIs. Each plugin owns its documented configuration and per-type schema. The [core and SDK licensing split](README.md#license) is also stable.

## Unstable surface

### Plugin context internals

Expect churn in internal context shapes and service wiring, including types such as:

- `EntityPluginContext`
- `ServicePluginContext`
- `InterfacePluginContext`
- base plugin context internals

If you build plugins against internal context details, pin versions tightly.

### Internal services and non-exported modules

Anything not exported from a package entrypoint should be treated as internal. In practice, that includes a lot of implementation detail under `shell/*` and package-local helpers.

Examples:

- search scoring weights
- embedding model selection
- queue internals
- prompt assembly internals
- messaging topic internals
- DB query details

### Log schema

Log output is for humans and debugging, not a stable machine contract. Field names, formatting, and exact messages may change.

### Database internals

SQLite tables, drizzle migrations, and derived-cache behavior are internal implementation details. Use the runtime and entity APIs, not direct table access.

### Performance and tuning defaults

Batch sizes, retry policies, cache behavior, debounce timing, ranking weights, and similar defaults may change between releases.

### Build and authoring internals

The user workflow is stable; the implementation is not. Tooling choices, bundling details, generated entrypoints, and internal build plumbing can change.

## Versioning expectations

### Before `1.0`

- **Patch**: fixes, docs, and additive behavior
- **Minor**: may include breaking changes
- **Major**: reserved for the move to `1.0` semantics

### After `1.0`

Normal semver applies:

- **Patch**: fixes only
- **Minor**: backward-compatible additions
- **Major**: breaking changes

## If you are extending brains

Build against:

- documented CLI behavior
- documented `brain.yaml` fields
- documented plugin entrypoints and exports
- entity schemas you own or explicitly depend on

Do **not** build against:

- deep imports into package internals
- undocumented shell service behavior
- exact log output
- exact search ranking order for borderline cases

## When in doubt

If you are unsure whether a behavior or export is meant to be stable, open an issue and ask before depending on it.
