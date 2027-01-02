---
"@brains/auth-service": patch
"@rizom/brain": patch
---

Asking to sign in with a passkey no longer stores anything. Every request used to leave a challenge in the brain's database for ten minutes, without a limit, so anybody could fill it. A challenge now carries its own end and the brain's mark, and is written down only once somebody signed in with it. There is still no limit on asking, so nobody can use it up and keep the owner out. A sign-in that was open in a browser while the brain was upgraded has to be started again.
