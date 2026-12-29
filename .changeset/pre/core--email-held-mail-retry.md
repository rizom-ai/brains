---
"@rizom/brain": patch
"@brains/email": patch
---

An email the brain could not hand to triage is now tried again on its own, within seconds at first and at most five minutes apart, instead of waiting for the next email to arrive in a quiet mailbox. After downtime the brain also starts its other background work straight away rather than after the whole backlog of unread mail has been triaged.
