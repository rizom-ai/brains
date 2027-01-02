---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/matrix-server": patch
"@brains/plugins": patch
---

On a brain with its own Matrix homeserver, a person who was deleted no longer comes back as the next person of the same name. Their username is never given out again. Before, the brain took the deleted person's Matrix account for the new person's: messages from the old account counted as the new person's, with their rights, and invitations meant for the new person went to the old account.

Deleting a person now also signs their Matrix account out of every app, when `BRAIN_ENCRYPTION_KEY` is set. Element used to stay signed in.

Where this had gone wrong already, the brain puts it right at its next start: it asks which account the person has, and records that one.
