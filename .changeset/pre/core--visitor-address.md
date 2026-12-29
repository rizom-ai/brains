---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/plugins": patch
"@brains/http-host": patch
"@brains/auth-service": patch
"@brains/forms": patch
"@brains/paperstage-intake": patch
---

Tell visitors apart behind the brain's own proxy. Routes now get `visitorAddress` beside the socket peer: behind a private proxy it is the address Cloudflare saw, else the address the proxy forwarded. Form limits count per visitor instead of treating everyone behind the proxy as one network, and OAuth client registration no longer trusts address headers from anyone who sends them.
