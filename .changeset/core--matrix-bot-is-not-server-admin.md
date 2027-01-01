---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A brain's Matrix bot is no longer an admin of the brain's own homeserver. As the first account it was made one, and sat in the homeserver's admin room: the brain answered every registration and every user report there at the cost of the public budget, and an answer that began with `!admin` ran as a command. A new homeserver makes nobody its admin. On an existing one, the brain takes its bot out of the admin room at its next start, before its chat answers anything, and closes that room: anyone else who was made an admin of the homeserver through it is none any more. Rooms, invitations, sign-in, backups and restores work as before.
