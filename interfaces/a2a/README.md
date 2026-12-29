# @brains/a2a

A2A (Agent-to-Agent) interface plugin. Enables brain instances to discover and communicate with each other using the [A2A protocol](https://a2a-protocol.org/latest/specification/).

## What it does

- Serves an **Agent Card** at `/.well-known/agent-card.json` for discovery
- Serves a peer it trusts a fuller card, with its shared skills, on a signed `agent/getAuthenticatedExtendedCard` request; any other caller gets the public card
- Accepts **JSON-RPC 2.0** requests at `/a2a` (message/send, tasks/get, tasks/cancel)
- Routes tasks through AgentService for AI-powered responses
- Provides an **agent_call** tool for calling remote A2A agents

## Agent calling semantics

`agent_call` accepts exact domain-like agent targets while preserving directory gates:

- saved agents are callable only when their saved status is **approved**
- saved `discovered` or `archived` agents fail closed before network contact
- saved agents resolve at the caller's access: an agent saved above the caller's level is treated as an unsaved domain, and its saved status stays hidden
- unsaved exact domains are verified via `/.well-known/agent-card.json` and may be called one-shot without being saved
- an Agent Card is accepted only when its endpoint is `https://` on the host it was fetched from; `agent_connect` and `agent_scan_directories` apply the same check before saving
- `agent_call` never auto-saves; save/connect explicitly with `agent_connect`
- raw URLs and ambiguous display names are not valid `agent_call` targets; connect/save or clarify them first

## Configuration

```yaml
# brain.yaml
plugins:
  a2a:
    organization: rizom.ai
```

A2A is served on the runtime's shared HTTP host:

- local: `http://localhost:8080/a2a`
- deployed: `https://your-domain.com/a2a`
- agent card: `/.well-known/agent-card.json` on the same host

## Testing with A2A Inspector

The [A2A Inspector](https://github.com/a2aproject/a2a-inspector) is the official debugging tool for A2A agents (like MCP Inspector for MCP).

### Run with Docker

```bash
git clone https://github.com/a2aproject/a2a-inspector
cd a2a-inspector
docker build -t a2a-inspector .
docker run -d --network=host a2a-inspector uv run -- uvicorn app:app --host 0.0.0.0 --port 5001
```

Open `http://localhost:5001` and connect to `http://localhost:8080`.

### Manual testing

```bash
# Fetch Agent Card
curl http://localhost:8080/.well-known/agent-card.json | jq

# Send a message
curl -X POST http://localhost:8080/a2a \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "message/send",
    "params": {
      "message": {
        "kind": "message",
        "messageId": "test-1",
        "role": "user",
        "parts": [{"kind": "text", "text": "Hello, what can you do?"}]
      }
    }
  }'
```
