---
"@rizom/brain": patch
---

A public entry that arrives new, such as a doc an import creates, gets its ATProto record right away. Records followed edits, publishes and deletions but not creation, so a new public doc had no record, and no other brain could reference it, until the next restart or edit.
