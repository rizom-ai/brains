---
"@brains/plugins": patch
"@brains/studio": patch
---

When a Trusted editor narrows the visibility of a record that is shared with individual readers, Studio now says that only an Admin can do this (403). It used to answer "Could not verify who will see your edits. Try again." on every retry.
