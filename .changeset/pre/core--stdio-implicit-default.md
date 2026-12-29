---
"@brains/app": patch
"@rizom/brain": patch
---

MCP clients can launch a core-only brain without setting the transport explicitly. When MCP defaults to stdio, startup logs stay off the protocol stream, only the MCP process reads the client's requests, and closing stdin ends the session.
