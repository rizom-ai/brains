---
"@rizom/brain": patch
"@brains/app": patch
"@brains/core": patch
"@brains/mcp-service": patch
"@brains/mcp": patch
"@brains/plugins": patch
"@brains/ai-service": patch
"@brains/agent-discovery": patch
"@brains/site-content": patch
---

Expose MCP output schemas and structured results alongside JSON text. Report failed calls to MCP and remote CLI clients, support declared tool approvals, and poll individual jobs by ID. Discover remote commands with `help`, resolve ambiguous names explicitly, and pass structured CLI fields as JSON. Basic MCP still exposes only `chat` and `confirm`.
