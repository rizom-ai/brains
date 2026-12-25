---
"@rizom/brain": patch
"@brains/http-host": patch
"@brains/plugins": patch
"@brains/core": patch
"@brains/utils": patch
"@brains/auth-service": patch
"@brains/a2a": patch
"@brains/mcp": patch
"@brains/web-chat": patch
"@brains/chat": patch
"@brains/studio": patch
"@brains/webdav": patch
"@brains/matrix-server": patch
"@brains/paperstage-intake": patch
---

A brain refuses a request whose body is over 1 MB with 413, where it used to hold up to 128 MB of anyone's. A body that names no length is cut off at the limit. Routes that need more say how much: a chat conversation 32 MB, a message from another agent 8 MB, MCP calls and Slack events 4 MB, an open entry synced with a chat 2 MB, A2A requests 2 MB, chat uploads 50 MB, Studio saves 32 MB, uploads 25 MB and room files 24 MB. Studio says so when a file for a chat is too large. The drive and the Matrix homeserver still apply limits of their own.

What another brain answers is read up to a limit too, during sign-in and when asking it for entries or skills, and Paperstage's record of who asked in the last hour holds at most 2,000 networks.
