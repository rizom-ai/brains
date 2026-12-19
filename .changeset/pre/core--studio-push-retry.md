---
"@brains/studio": patch
---

Retry a refused, timed-out or unread Studio Inbox notification on its own, about 1 s, 4 s, 16 s and so on up to 5 minutes apart, for up to eight attempts. Previously it waited for an unrelated Inbox change. An accepted notification is never sent again.
