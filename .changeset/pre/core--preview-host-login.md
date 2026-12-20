---
"@brains/http-host": patch
"@brains/auth-service": patch
"@brains/plugins": patch
"@brains/core": patch
"@rizom/brain": patch
---

Site previews now require login by default. Sign in with your usual passkey to return to the page you opened. Signing out also closes preview access. To share the entire preview, including drafts, set `http.previewRequiresLogin: false` in `brain.yaml` and restart the brain.
