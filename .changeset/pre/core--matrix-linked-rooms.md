---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A Matrix account a person links from another server joins the rooms they already share with the brain's bot. When the link completes, the bot invites the new account into each of those rooms. It skips the person's direct room with the brain, which the new account opens for itself, and rooms the account is already in. A failed invite is logged, and the link stands.
