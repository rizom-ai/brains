---
"@rizom/brain": patch
"@brains/chat": patch
"@brains/conversation-memory": patch
"@brains/conversation-service": patch
"@brains/plugins": patch
---

In a chat channel guests can read, the brain now makes decisions, insights, action items and proposed comments only from what team members say. Until now a guest's "we decided X" could be recorded as the team's decision. A guest's words there are no longer a source for a record or quoted in one. When a team member agrees with a guest, the record holds what the member said. A team member there is a person linked to the brain at Trusted level or above, or an account the brain's configuration trusts. In a channel only the team can read (one of the `teamChannels`, or any channel of the brain's `spaces` while that list is empty), nothing changes: what anyone says counts, with or without a linked account. Records made earlier stay as they are. Messages stored before this version still count in a team's channel; in one guests can read, nothing new is recorded from them.
