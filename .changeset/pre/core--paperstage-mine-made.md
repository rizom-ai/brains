---
"@rizom/brain": patch
---

My paperstages lists what a visitor made, not only what they claimed with the claim form. A paperstage made in a signed-in browser is claimed for that email at once, and signing in claims the ones this browser made before (each proved by the token it was made with) unless another email claimed it first. Such a claim is the same record the claim form makes, so the paperstage no longer expires and can be edited from any browser signed in with that email; it alerts no one and puts no to-do in the Inbox. The sign-in cookie is now marked Secure behind the brain's proxy.
