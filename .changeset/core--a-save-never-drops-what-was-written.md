---
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/identity-service": patch
"@brains/content-formatters": patch
"@brains/utils": patch
"@brains/action-items": patch
"@brains/assessment": patch
"@brains/conversation-memory": patch
"@brains/faq": patch
"@brains/seminar": patch
"@brains/topics": patch
"@brains/analytics": patch
"@brains/directory-sync": patch
"@brains/quiz": patch
"@brains/site-info": patch
"@brains/studio": patch
"@brains/webdav": patch
---

A save never drops what was written. Before, a sentence under **Material** in a new guide was answered with "created" and was gone, and so was text in the wrong place in every other type with fixed sections.

- A paragraph in a list of texts, such as a skill's **Examples** or a style guide's traits, is kept as an item.
- Any other text a type has no place for refuses the save. The message quotes the text, names the heading it is under and says what that section takes. It is the same in Studio, over the drive, and for an assistant.
- A synced file with such text stays on disk as its author wrote it, and the sync reports the text. Before, the next export replaced the file without it. When the entry has changed too, the file's text is kept as a conflict in the Inbox.
- A topic keeps a **Sources** section a person wrote. Only the source lists of old topics are left out.

Package authors: this also holds for your own types. A write is refused when `encode` leaves out words of the body it was given. Words it moves to the header count as kept.
