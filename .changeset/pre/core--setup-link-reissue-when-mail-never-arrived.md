---
"@rizom/brain": patch
"@brains/auth-service": patch
---

`brain auth new-setup-link` prints a new first setup link and ends the one before it, also when that one was sent by mail. Before, a mistyped `MAIL_TO` locked the owner of a new brain out for up to 24 hours: the emailed link was protected and nothing in the log said it existed. The command runs only on the machine the brain runs on. While nobody can sign in, the log now says at each start that the link went by mail and names this command, never the link itself. That link keeps working through restarts and redeploys for as long as it is valid: until it is used or expires, the brain sends and logs no other.
