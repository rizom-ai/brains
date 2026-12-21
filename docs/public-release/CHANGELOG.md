# Changelog

All notable changes to `brains` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows pre-1.0 versioning as documented in [STABILITY.md](STABILITY.md): minor versions can include breaking changes; patch versions are reserved for bug fixes and additive changes.

## [Unreleased] — 0.2.0-alpha cycle

### Changed

- Consolidated agent-facing tool namespaces. Canonical replacements are:
  - playbook lifecycle actions now use `playbook_manage`;
  - directory sync/status/history actions now use `directory_sync`;
  - publishing queue and publish actions now use `publishing_manage`;
  - Buttondown subscriber subscribe/unsubscribe/list actions now use `newsletter_subscribers`.
- Split internal tool registration from agent and direct-MCP exposure using `agentTool` and `directMcpExposure` metadata. MCP `chat` and `confirm` are direct-MCP tools only, and direct MCP basic/debug exposure is now evaluated independently from the agent tool set. Rover preset agent-tool snapshots are documented in [Rover agent tool surface](../rover-agent-tool-surface.md).
- Changed MCP `basic` mode to advertise only `chat` and `confirm`, ensuring reads and writes use the brain's system prompt and context. Raw tools now default to the Admin-only `debug` surface unless they explicitly opt into `basic`; debug behavior is otherwise unchanged.
- Cloudflare `analytics_query` remains available to Admin operators through debug MCP but is no longer exposed as an agent tool; aggregate traffic questions should route through the system analytics/insights surface until the typed `system_analytics` replacement lands.
- First-passkey setup URL retrieval remains Admin-only and is exposed to the agent only while setup is incomplete.

### Removed

- Removed agent/MCP tool registrations for maintenance operations that run through lifecycle or direct service paths instead:
  - `content-pipeline_ensure-assets`;
  - `obsidian-vault_sync-templates`.
- Removed legacy registered agent tool names for playbooks, directory sync, and publishing instead of keeping compatibility aliases. Callers must route through the canonical action-discriminated tools listed above.

## Before the 0.2.0-alpha cycle

No `0.1.0` was published. The first public alphas of `@rizom/brain` were `0.1.1-alpha.0` through `0.1.1-alpha.16`. One out-of-sequence version, `1.0.1-alpha.17`, was published to `@rizom/brain` and `@rizom/ops` before the `0.2.0-alpha` cycle started; it is not a `1.0` release. The entries for those versions are in [packages/brain-cli/CHANGELOG.md](../../packages/brain-cli/CHANGELOG.md).

The project is pre-stable in the `0.x` series. The core is AGPL-3.0-only and the SDK and contract packages are Apache-2.0; see [README.md](../../README.md#license).
