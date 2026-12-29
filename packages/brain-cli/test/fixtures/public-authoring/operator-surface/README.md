# Reading operator surface — public contract fixture

This standalone package is the checked authoring target for the additive public
operator-surface contract. It compiles against the local public service entry,
and every imported helper is classified in the stable export ledger. The
combined Phase 6 packed consumer installs the Account settings, Dashboard, and
Studio contracts from standalone tarballs.

The target package demonstrates one service-family import and three related
capabilities. Definitions are validated and frozen at module scope; their
loaders/actions bind once inside the typed service factories after setup:

- principal-owned reading-provider settings, including one write-only secret;
- an independently declared schema-validated Dashboard widget;
- a read the agent calls as the tool `reading-operator_list`, declared once
  with its input, output and permission and bound in `operations`;
- a bookmark count contributed to `system_analytics` as `reading-count` with
  `analytics.report("reading-count", boundRead)`, retaining `reading-operator_count` for direct MCP;
- an action the agent runs on a batch through `reading-operator_act`, with one
  prepared confirmation, which the workspace offers as its refresh button
  through `workspaceActionOf`; and
- an independently declared schema-validated Studio workspace with typed query
  state, an entity catalog, a durable-job action, prepared confirmation, and a
  form action that writes the package's own `queued-reading` type as the
  operator who submitted it; its `ask` names that saved-readings read, so a
  question about the page is answered from it at the chosen tag; and
- a provider connection: a launch action claims a single-use state for the
  operator's account and Studio session and sends their browser to the
  provider's consent page, and the provider's `protocol` callback route
  redeems it to write that operator's settings and returns the browser to the
  workspace with how the connection went; the workspace loader reads the token
  back sealed, and only `reveal()` hands the provider call the string.

Every loader and action acts as its caller: loaders read at the caller's
visibility, and `src/caller-type-canary.ts` pins that only an action writes,
and only the package's own types.

The source intentionally contains no package identity plumbing, registry call,
host route, renderer name, UI-framework import, process role, or private
workspace dependency. Dashboard and Studio receive their distinct typed semantic view profiles; the hosts own markup, themes, loading/error states, confirmation, routing, accessibility, query URLs, and lifecycle.

The original operator composition predates the shared analytics report and
custom agent capability. See the [fixture peer floors](../README.md) for
which releases cover these additions. The registry check builds the fixture
against the exact nominated package, not every version in its peer range.

See [CAPABILITY_INVENTORY.md](./CAPABILITY_INVENTORY.md) for the complete
capability inventory and the
[stable authoring ledger](../../../../../../docs/public-release/AUTHORING_API_0.2.md)
for the delivered contract. Generic workspace-definition launch references
remain a separate future contract change. [PORTS.md](./PORTS.md) remains the
historical four-workspace Phase 1 sketch.
