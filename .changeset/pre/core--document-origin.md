---
"@brains/document": minor
"@brains/document-plugin": minor
"@brains/directory-sync": minor
"@brains/webdav": minor
"@rizom/brain": minor
---

A document declares where it came from: `origin` is `uploaded` for a file a person put in the brain (upload, the drive, Obsidian, a synced folder) and `rendered` for a view the brain made of another entry. Documents stored before the field read as `rendered` when they name a source entry and `uploaded` otherwise, through `documentOrigin`; their files are left as they are until their next save.
