---
"@brains/auth-service": patch
"@rizom/brain": patch
---

Approving a sign-in twice, too late or after the brain started again no longer ends on "Invalid authorization approval token". The brain asks for the approval once more, or goes straight on where it was already given.
