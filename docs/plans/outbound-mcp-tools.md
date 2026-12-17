# Using external MCP tools from Brain chat

## Status

Parked proposal. No runtime change or new configuration is approved. Start only when there is a specific external server, a tool, a caller and a question that needs it.

## What this would add

An operator could give the Brain’s agent access to selected tools on an external MCP server. For example, an Admin could ask about an issue in a project tracker without importing the tracker into the Brain. The answer would identify the external source. The Brain would not sync the tracker or make its contents available to guests.

This is distinct from three things that work today:

- Connecting an assistant to a Brain’s existing `/mcp` endpoint via **Studio → Account → AI tools**. See [MCP setup](../interface-setup.md#mcp).
- Calling a Brain with `brain --remote` using `packages/brain-cli/src/lib/mcp-client.ts`.
- Giving a Brain a native tool through a service plugin and choosing its agent, MCP and CLI visibility.

Leave those paths and Brain-to-Brain communication unchanged. If one of them solves the first use case, stop there.

## First release: one approved read

1. **Prove the contract locally.** Use the existing `@modelcontextprotocol/client` SDK against a local Streamable HTTP fixture with one read and one write. Exercise discovery, input validation, structured and text results, errors, deadlines and shutdown. Preserve the failure flag and structured content alongside the text, as the CLI wrapper does, without depending on CLI internals.
2. **Make the connector opt-in.** Add a service plugin under `plugins/` using `defineServicePlugin` from `@brains/sdk`. Register it in the canonical catalog, not a default bundle. Define Zod configuration for operator-approved endpoints, credential references and explicit tool mappings. Keep this separate from `plugins.mcp`, which configures the Brain’s own server. No model-supplied URLs or credentials.
3. **Expose a narrow tool.** Map each approved read to a stable local name and reviewed input schema. Compare the remote contract before use; reject missing or changed contracts. Discovery is for review, not automatic activation. An upstream read-only annotation alone is not approval. Start Admin-only, agent-visible, with `directMcpExposure: "none"` and no CLI command. Check caller permissions at execution too, including calls through MCP `chat`.
4. **Limit what crosses the boundary.** Send only validated tool arguments, not the transcript or unrelated notes. Treat returned content as data, cap its size and label its source. Log the connection, tool, caller, outcome and duration without raw arguments, results or credentials. An unavailable server must not block Brain startup or unrelated chat. Report the failed lookup rather than inventing an answer.

## Acceptance and rollback

- With the connector disabled, the agent, CLI and basic/debug MCP tool lists match their baselines. Basic MCP still advertises only `chat` and `confirm`.
- With it enabled, an Admin can ask the agreed question and receive a sourced answer. The fixture records only the expected arguments. No direct upstream tool appears on either MCP surface.
- A guest, an unauthorized team member, an unlisted tool, invalid input or a changed schema produces zero upstream tool calls. Adding a tool on the server grants no access.
- Test timeout, cancellation, malformed output, denied access and recovery with the fixture. Run targeted plugin tests, typecheck and lint, then verify the agent path in a canonical local test app. No production account is needed.
- Remove the mapping and restart. Verify that the tool disappears, the connection closes and ordinary chat still works.

## Follow-ups, only on demand

- **Studio and OAuth:** distinguish personal and shared connections before adding consent, renewal, revocation and connection health. Keep outbound connections separate from Account → AI tools. Review the existing OAuth broker before adding provider-specific flows.
- **Writes:** use the existing pending-confirmation flow. Show the destination and exact action; bind approval to caller, connection, tool and arguments. Recheck permissions before execution. Never retry an ambiguous write automatically.
- **Local stdio:** consider separately for operator-managed installations. Do not accept arbitrary process commands from chat or a remote server.
