---
"@brains/matrix-server": patch
"@brains/utils": patch
"@rizom/brain": patch
---

Wrong passwords sent to a brain's Matrix address no longer keep its bot from signing in: the brain refuses them before they reach the homeserver. When the homeserver limits the bot's sign-in or is away, the brain keeps trying instead of leaving the bot without encryption until the next start.
