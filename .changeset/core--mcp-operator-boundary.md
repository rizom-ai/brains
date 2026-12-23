---
"@rizom/brain": patch
"@brains/mcp": patch
"@brains/mcp-service": patch
"@brains/ai-service": patch
"@brains/ai-evaluation": patch
---

Basic MCP now exposes only chat and confirm. To use direct tools, resources, templates or prompts, enable debug mode and connect as an Admin. Other OAuth callers keep basic access, and a missing or invalid role is rejected. Clients can review additional confirmations individually and distinguish approved and cancelled actions from expired, unresolved or failed approvals.
