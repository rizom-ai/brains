---
"@rizom/brain": patch
"@brains/playbooks": patch
"@brains/ai-service": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/entity-service": patch
"@brains/plugins": patch
---

Guides and reviews in chat:

- With a review paused, another guide in the same chat now moves on when you save what it asked for, and Studio shows that guide's progress again. Before, the save could count for the review instead, and the guide stayed stuck.
- Asked for in a shared chat or channel, a review now says that it needs a private chat. Before, it reported that it had started and could never finish.
- When you edit a guide while it is running, its status now says that the guide changed, and starting it again begins fresh with the edited version. Before, the old run stayed open and could not be completed.
- A short answer to the brain's own question, such as "Two hours", now lets a review finish, and "Yes" to "Shall I run it again?" starts a new one. The checks before a Board note, a card move (also from the Inbox) and an expected decision date read what the brain said just before too, so "Yes" to such an offer counts there as well. Approvals are unchanged.
- After a repeat review that you closed halfway, the next one again shows what changed since the last completed review.
- In a chat that others can read, a guide written for admins no longer appears in their answers, and their questions no longer complete it.
