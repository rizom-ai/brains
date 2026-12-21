---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/core": patch
---

The login-protected site preview, which includes drafts, now opens only for admins. Anyone else who signs in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so an account that is no longer an admin loses preview access straight away. Admins sign in as before.
