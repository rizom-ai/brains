---
"@brains/ai-service": patch
"@brains/contracts": patch
"@brains/mcp-service": patch
"@brains/plugins": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@brains/mcp": patch
"@brains/chat": patch
"@brains/chat-repl": patch
"@brains/seminar": patch
---

Review the exact outgoing message and recipients before an assistant asks another brain. Only the original requester can send it, once. Guest questions stay local. Seminars that generate later messages require a direct operator call. Direct MCP and CLI tools keep their existing permissions.
