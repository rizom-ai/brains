---
"@rizom/brain": patch
"@brains/auth-service": patch
---

Ending a connection now ends the access token its client already holds. Before, a Claude or other MCP client kept working for up to 15 minutes after "revoke all sessions", after the person removed a linked brain, and after its own connection was revoked, because only the token's signature and the person's status were checked. Each request now also checks that the connection the token was issued under still stands. Access tokens issued before this update are refused once, and clients renew them on their own.

It also ends what was approved and not finished. Before, a client whose approval was still waiting, up to 10 minutes, could complete its connection after the person had revoked all their sessions or an admin had suspended them. Revoking all sessions and suspension now end waiting approvals and unfinished sign-ins with another brain, and the exchange itself refuses a person who is not active or whose approving session was signed out or revoked.
