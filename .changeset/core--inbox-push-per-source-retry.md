---
"@rizom/brain": patch
"@brains/studio": patch
---

A Studio Inbox notification no longer waits behind a source that cannot be read or delivered. Before, while one Inbox source waited for its retry (up to five minutes), a new item in any other source was held until that retry ran. Now each source backs off on its own: a healthy source's new item is pushed within a second, and a failing source is read again on its own retry schedule.
