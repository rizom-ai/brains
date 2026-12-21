---
"@brains/auth-service": patch
"@rizom/brain": patch
---

The OAuth approval page can no longer be shown inside another site's frame, so no page can trick a signed-in user into approving a client with a hidden click. Every sign-in, setup and approval page now refuses framing and restricts which scripts and styles can run.
