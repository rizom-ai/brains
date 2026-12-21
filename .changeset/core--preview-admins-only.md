---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/core": patch
"@brains/contracts": patch
"@brains/plugins": patch
"@brains/site-builder-plugin": patch
---

The login-protected site preview, which includes drafts, now opens only for admins. Anyone else who signs in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so an account that is no longer an admin loses preview access straight away. Admins sign in as before. Studio's Site page offers **Open preview** only to those who can open it: admins when the preview requires login, and everyone who opens Site when it is public. Trusted members can still build the preview.
