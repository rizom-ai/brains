---
"@brains/auth-service": patch
"@brains/contracts": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A person can sign in to a brain through another brain they have an account on, with no passkey there. On the Account page they link their brain by its domain: that brain asks "Sign in to <host> as <name>?", and the link records their account there. Afterwards, the login page's "Sign in with your brain" signs them in, and Studio and Claude continue from that sign-in. The brain they sign in through remembers each approval and lists it on their Account page, where they can remove it. A sign-in starts only toward a brain someone here has linked, every request goes to a public address only, and the ID token's issuer, audience, nonce, signature and expiry are verified.
