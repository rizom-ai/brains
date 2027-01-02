---
"@brains/auth-service": patch
"@brains/admin": patch
"@brains/contracts": patch
"@rizom/brain": patch
---

**Confirm delivered** stays on an invitation after the brain restarts. When you invite someone by hand and pass the link on yourself, they can register only once you confirm it. A restart or a deploy in between took the button away, and the person was told that the link was not confirmed. The brain now reads the waiting delivery from its database, so the button is there until you use it, cancel the invitation or make a new link.
