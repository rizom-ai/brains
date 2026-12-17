---
"@brains/app": patch
"@brains/utils": patch
"@rizom/brain": patch
---

A brain set to `plugins.mcp.transport: stdio` now works as a stdio MCP server when a client launches `brain start`. Its stdout carries only MCP messages: the startup banner, the `/setup` URL, the ready lines and every other log line of the supervisor, the migration step, the web process and the worker go to stderr. Requests are answered whenever they are sent, including after the worker has started, where they used to be lost. The brain stops when the client closes its end of the connection.
