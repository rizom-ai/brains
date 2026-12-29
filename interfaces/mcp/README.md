# @brains/mcp

MCP transport layer implementation for Brain applications.

## Overview

This package provides transport protocols (stdio and HTTP) for the Model Context Protocol server. It handles client connections, request routing, and transport-specific requirements like logging.

## Features

- **STDIO Transport**: For local process communication (Claude Desktop, VS Code)
- **HTTP Transport**: For web-based clients with SSE support
- **Transport-specific logging**: stderr for STDIO, console for HTTP
- **Stateless HTTP**: Resolve the caller's permissions on each request
- **Tool exposure**: Basic mode routes reads and writes through `chat`/`confirm`; debug adds direct access for Admins only

## Installation

```bash
bun add @brains/mcp
```

## Usage

### As an interface plugin

Configure `mcpInterface` in `brain.yaml`. See [Interface Setup](../../docs/interface-setup.md#mcp) for authentication and client setup.

```yaml
plugins:
  mcp:
    transport: http # or stdio for a client that launches the brain
    mode: basic # default; chat and confirm only
```

### Protocol registration without a transport host

The hosted plugin's `createProtocolPlugin()` returns a fresh instance of
`mcpProtocol` with the same identity, protocol mode, and
shared `chat`/`confirm` handlers, but no HTTP routes, endpoint advertisements, or
listener daemon. Install either the hosted interface or its protocol plugin, not
both under the same `mcp` identity.

The embedding connects SDK transports to permission-scoped servers created by the
shell's MCP service. It owns connection cleanup and must supply trusted caller
context; protocol-only registration is not an authentication bypass for remote
clients. Hosted HTTP still requires the brain to serve HTTP and retains its authentication and
debug-mode checks.

The evaluator uses this registration path for `--mcp-basic`. It does not change
transport configuration, start an HTTP listener, or open stdio. From
`packages/brain-cli`, run the protocol-specific regression with:

```bash
bun run eval:personal --mcp-basic --test mcp-long-note-update --skip-llm-judge
```

Protocol evals assert what MCP actually exposes. A confirmation contains the
pending action and summary, not the agent's internal read-call trace. The
long-note protocol case checks exact pending edits, unchanged storage after
cancellation, and exact saved content and metadata after approval. In-memory
protocol evals do not cover HTTP authentication, proxy deadlines, or Cloudflare.

### Transport Implementations

#### STDIO Transport

A local client launches `brain start` with `transport: stdio`. Only protocol
messages go to stdout; logs go to stderr. The `mcp:stdio` identity must be an
Admin to start in debug mode.

#### HTTP Transport

For web-based MCP clients. The HTTP transport opens no port of its own: the
interface mounts it on the brain's own web server, at `/mcp` and `/status`.
A configuration that still sets the retired `httpPort` is refused with a
message saying to remove it.

## Transport Logger

Special logging requirements for transports:

```typescript
// STDIO must use stderr (stdout is for protocol)
const stderrLogger = createStderrLogger();

// HTTP can use regular console
const consoleLogger = createConsoleLogger();

// Adapt existing logger
const transportLogger = adaptLogger(existingLogger);
```

## HTTP Endpoints

The HTTP transport provides these endpoints:

- `POST /mcp` - Handle stateless MCP requests for both 2026-07-28 and legacy clients
- `GET /mcp` - Reserved for protocol streams; legacy session requests return `405`
- `DELETE /mcp` - Legacy session termination requests return `405`
- `GET /status` - Server status

## Stateless HTTP

HTTP requests carry their own protocol and authentication context. The server
verifies the bearer on every request and builds a fresh permission-scoped MCP
server from the live registry. There are no MCP session IDs, in-memory session
maps, or idle-session settings. The SDK's default stateless legacy path keeps
pre-2026 clients working without retaining server-side session state.

### Silent requests and keepalives

Modern HTTP exchanges use the SDK's `responseMode: "sse"`, so its default
15-second keepalive comments cover silent work such as model generation. In
`auto` mode, streaming would not start until a result or progress notification;
that initial silence can exceed a reverse proxy's response-header deadline.

This is an SSE response within **Streamable HTTP**, not the older HTTP+SSE
transport or a new session protocol. The SDK owns framing, keepalives, and
cleanup. Request authentication still precedes streaming, cancellation and
shutdown abort active modern handlers, and stateless legacy serving is unchanged.
Keepalives do not shorten model execution or remove client/hard request deadlines.

## Permissions

- **STDIO**: Uses the configured level for `mcp:stdio`.
- **Direct loopback without authentication**: Uses the level for `mcp:http`; basic mode only.
- **OAuth**: Requires the `mcp` scope and a valid caller role on every request. A missing or invalid role is rejected, never assumed to be Admin.
- **Static bearer token**: Local development only; acts as a non-Anchor Admin.

Configure in your app's permission settings:

```typescript
import { defineConfig } from "@brains/app";

const config = defineConfig({
  permissions: {
    rules: [
      { pattern: "mcp:stdio", level: "admin" }, // Local MCP
      { pattern: "mcp:http", level: "public" }, // Remote MCP
    ],
  },
});
```

## Configuration

### Plugin Configuration

```typescript
interface MCPConfig {
  transport: "stdio" | "http";
  mode?: "basic" | "debug"; // default: "basic"
  authToken?: string; // Static bearer token: local development only; a production brain refuses it
}
```

`basic` mode is the default and is suitable for remote callers. It exposes only
the conversational adapters:

- `chat` — routes commands/reasoned requests through the brain agent
- `confirm` — resolves pending confirmations returned by `chat`

Every request — reads included — goes through `chat` so the brain's system
prompt, context, permissions, and confirmation flow stay in the loop. Successful
`chat`/`confirm` responses include `data.text`, `data.conversationId` and optional
`data.readYourWrites` handles with entity IDs and job IDs, not raw tool results. In basic mode, ask
through `chat` to retrieve or poll those results. For non-public saves, ask for
team/shared visibility or private/Admin-only
visibility explicitly; the agent maps those requests to the canonical
`system_create.visibility` field while basic mode continues to hide raw tools.

Only Admins on a `debug` server can call direct tools, read resources, use
resource templates or render prompts. Other OAuth callers retain basic access.
HTTP debug mode requires OAuth or a static development token.

For both modes, check `isError` before reading `structuredContent`. A pending
approval (`needsConfirmation: true`) is neither an error nor a completed write.
For `chat` and `confirm`, show the summary and preview of the first request and
each entry in `additionalConfirmations`. Call `confirm` separately for each
decision using that request's `args.approvalId`, `args.conversationId` and the
user's `confirmed` boolean. A direct debug tool instead takes its own returned
`args` unchanged after approval.

A resolved decision reports `data.approvalState` (`approved` or `cancelled`),
or top-level `approvalState` alongside follow-up requests. Errors include
`approval_expired`, `approval_waiting` and `approval_failed`.
See the [MCP result contract](../../STABILITY.md#http-and-mcp-clients).

### Transport Configuration

```typescript
// STDIO config
interface StdioMCPServerConfig {
  logger?: TransportLogger;
}

// HTTP config
interface StreamableHTTPServerConfig {
  logger?: TransportLogger;
  auth?: AuthConfig;
}
```

## Architecture

```
┌─────────────────────┐
│   MCP Client        │
│ (Claude, VS Code)   │
└──────────┬──────────┘
           │
    Protocol (stdio/HTTP)
           │
┌──────────▼──────────┐
│  Transport Layer    │
│   (this package)    │
├─────────────────────┤
│ • STDIO Server      │
│ • HTTP Server       │
│ • Authentication    │
│ • Logging           │
└──────────┬──────────┘
           │
┌──────────▼──────────┐
│   MCP Service       │
│  (shell/mcp-service)│
└─────────────────────┘
```

## Testing

Run `bun test` in `interfaces/mcp` for transport, authorization, conversation
and approval tests. Run `bun test` in `shell/mcp-service` for protocol registration
and permission filtering.

## MCP Tools

In `basic` mode, the interface exposes only the MCP interface tools:

- `chat` - Route commands and reasoned requests through the brain agent
- `confirm` - Confirm or deny a pending action returned by `chat`

Raw tools — reads and writes alike — are not advertised in `basic` mode. Use
`debug` mode only for local/operator inspection when you intentionally need raw
tool access (raw reads such as `system_search`, `system_get`, `system_list`, and
`system_job_status` included).

## Exports

- `mcpInterface` (default) — hosted interface definition
- `mcpProtocol` — protocol-only definition
- `mcpConfigSchema`, `mcpProtocolConfigSchema` and their input and output types

## License

AGPL-3.0-only
