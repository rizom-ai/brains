---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/chat": patch
"@brains/matrix-server": patch
---

A Matrix account an admin attaches under People is invited to the team's rooms by its Matrix ID, whatever display label it has. Before, a label such as "Ada at work" was used as the ID, so the person was never invited and the brain logged the failure every minute. An invitation that fails now waits a minute before the next try, then twice as long each time, up to a day. When it is down to once a day, one warning in the log names the person and the account. An account that cannot be invited no longer keeps the person's other accounts out.
