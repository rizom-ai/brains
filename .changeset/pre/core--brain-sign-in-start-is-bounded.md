---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/http-signatures": patch
---

Signing in through another brain is bounded. The start needs no account, and every one made this brain ask the other for its configuration and kept ten minutes of state. A network can now start 30 sign-ins in ten minutes and all networks together 1,000, after which the answer is 429 with a message to try again or use a passkey; people signed in or invited here are counted apart from strangers on the login page. The other brain's configuration is read at most once a minute.

A burst of signed requests to `/a2a` that name the same key now costs one request for that brain's keys in ten seconds, where each could cost two. A key a brain publishes while its old set is still remembered is found within ten seconds.
