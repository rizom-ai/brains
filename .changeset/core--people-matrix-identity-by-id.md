---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/chat": patch
"@brains/matrix-server": patch
---

A Matrix account an admin attaches under People is invited to the team's rooms by its Matrix ID, whatever display label it has. Before, a label such as "Ada at work" was used as the ID, so the person was never invited and the brain logged the failure every minute. An account the homeserver refuses is now asked again after a day instead, and no longer keeps the person's other accounts out.
