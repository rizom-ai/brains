---
"@brains/auth-service": patch
"@brains/core": patch
"@brains/mcp": patch
"@brains/plugins": patch
"@brains/studio": patch
"@rizom/brain": patch
---

HTTP MCP now requires authentication unless you explicitly bind the brain to loopback for direct local access. Passkey login and setup pages restrict which scripts can run, expired challenges are cleaned up, and signing out requires a same-origin POST instead of following a link.
