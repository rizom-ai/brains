---
"@brains/a2a": patch
"@brains/http-signatures": patch
"@rizom/brain": patch
---

A signed A2A request is now checked against the brain's own origin: its domain, or its auth issuer when it has no domain. A request a peer signed for another brain is refused, even when it arrives with that brain's Host. The same signed request is also answered only once: sending it again inside the signature's 60-second window is refused.
