---
"@rizom/brain": patch
"@brains/chat": patch
"@brains/conversation-memory": patch
"@brains/conversation-service": patch
"@brains/plugins": patch
---

In a chat space where guests write too, the brain now makes decisions, insights and action items only from what team members say. Until now a guest's "we decided X" could be recorded as the team's decision. A guest's words are no longer a source for a record or quoted in one. When a team member agrees with a guest, the record holds what the member said. A team member is a person linked to the brain at Trusted level or above, or an account the brain's configuration trusts; being able to write in the space is not enough, so link your colleagues' chat accounts. Records made earlier stay as they are. Messages stored before this version are not read for new records.
