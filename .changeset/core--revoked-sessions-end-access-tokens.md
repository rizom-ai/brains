---
"@rizom/brain": patch
"@brains/auth-service": patch
---

Ending a connection now ends the access token its client already holds. Before, a Claude or other MCP client kept working for up to 15 minutes after "revoke all sessions", after the person removed a linked brain, and after its own connection was revoked, because only the token's signature and the person's status were checked. Each request now also checks that the connection the token was issued under still stands. Access tokens issued before this update are refused once, and clients renew them on their own.
