---
"@brains/auth-service": patch
"@rizom/brain": patch
---

A few networks can no longer use up "Sign in with your brain" for everyone else. All networks together can still start 1,000 sign-ins in ten minutes and one network 30, but only 200 of the 1,000 now go to networks that started one already. The other 800 are kept for first starts, so it takes 800 networks instead of 34 to close it. Visitors behind a proxy the brain was not told about share the 200.
