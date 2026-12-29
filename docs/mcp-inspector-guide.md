# MCP Inspector Quick Guide

Use MCP Inspector to inspect the HTTP MCP endpoint exposed by a running brain.

## Local OAuth setup

### 1. Start the brain

```bash
cd mybrain
brain start
```

If this is a fresh auth store, the brain logs a one-shot `/setup` URL. Open it locally and register a passkey before connecting OAuth-capable clients.

The local MCP URL is:

```text
http://localhost:8080/mcp
```

### 2. Start MCP Inspector

Keep Inspector's own authentication enabled. Use the local URL it prints, including its session token. Keep that URL private. Signing in to the Brain is a separate step.

```bash
npx @modelcontextprotocol/inspector
```

Open the Inspector UI it prints, usually:

```text
http://localhost:6274
```

### 3. Connect to the brain

In Inspector:

- **Transport**: Streamable HTTP
- **Server URL**: `http://localhost:8080/mcp`
- **Authentication**: use the OAuth flow when offered by Inspector

The brain advertises OAuth metadata, opens a browser/passkey authorization flow, and issues an access token with the `mcp` scope. Current clients can identify themselves through an HTTPS Client ID Metadata Document; deprecated Dynamic Client Registration remains available as a compatibility fallback.

List tools in Inspector. In the default `basic` mode, even Admins see only `chat` and `confirm`. Reads and writes go through the agent; there are no direct resources, resource templates or prompts.

If `chat` returns `needsConfirmation`, review the summary and preview of each request, including any `additionalConfirmations`. Call `confirm` separately for each user decision with its `args.approvalId`, `args.conversationId` and `confirmed` boolean. Check `isError` before reading the result. After a write, ask through `chat` about entity or job IDs in `data.readYourWrites`.

## Debug mode

For local/operator inspection, configure MCP with `mode: debug` to advertise raw tools. Keep the default HTTP transport so Inspector can connect as above:

```yaml
plugins:
  mcp:
    mode: debug # transport stays http, the default
```

Sign in through OAuth as an Admin. You should now see raw tools such as `system_get` and `system_job_status`, plus resources, templates and prompts. Trusted and Public callers still get only `chat` and `confirm`. After changing roles, refresh discovery: a cached listing does not grant access. HTTP debug requires OAuth (`auth-service`) or a local development token, which acts as Admin.

Use `debug` only when you intentionally want to bypass the agent-gated command path for inspection or development.

## Static-token mode for local development

The static token is for local development only; a production brain refuses it. Use it against a local brain with clients or Inspector versions that cannot complete OAuth.

1. Configure a fallback token:

   ```yaml
   plugins:
     mcp:
       authToken: ${MCP_AUTH_TOKEN}
   ```

2. Set it in `.env`:

   ```bash
   MCP_AUTH_TOKEN=test-token-12345678901234567890123456789012
   ```

3. In Inspector, set:
   - **Header Name**: `Authorization`
   - **Bearer Token**: `test-token-12345678901234567890123456789012`

Inspector sends:

```text
Authorization: Bearer test-token-12345678901234567890123456789012
```

## Production setup

For production servers:

- **Server URL**: `https://yourdomain.com/mcp`
- **Transport**: Streamable HTTP
- **Authentication**: OAuth/passkey flow; a production brain refuses the static token

Always use HTTPS in production. Preserve the deployment volume that backs `/app/data/auth`; losing it invalidates passkeys, sessions, OAuth clients, signing keys, authorization codes, and refresh tokens.

## Troubleshooting

### Connection refused

- Check the server is ready: `curl http://localhost:8080/health/ready`
- Verify port 8080 is not blocked

### OAuth loop or authorization failed

- Confirm you registered the first operator passkey from the `/setup` URL
- Clear the Inspector/client's cached MCP OAuth state and retry
- Verify the server URL exactly matches the endpoint you are connecting to, including scheme/host/port

### Authentication failed in static-token mode

- Verify the token matches exactly what's in `.env`
- Check the Authorization header format: `Bearer <token>`
- Ensure there are no extra spaces before/after the token

### CORS issues

- The server includes CORS headers by default
- If using a custom domain, ensure it's properly configured

## Security notes

- Prefer OAuth/passkeys over `MCP_AUTH_TOKEN`
- Use the static token only in local development; a production brain refuses it
- Rotate fallback tokens regularly
- Keep auth state outside `brain-data`
