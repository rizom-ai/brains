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
"@brains/contracts": patch
"@brains/core": patch
"@brains/content-service": patch
"@brains/blog": patch
"@brains/decks": patch
"@brains/newsletter": patch
"@brains/social-media": patch
"@brains/profile": patch
"@brains/pamphlet": patch
---

A save never drops what was written. Before, a sentence under **Material** in a new guide was answered with "created" and was gone, and so was text in the wrong place in every other type with fixed sections.

- A paragraph in a list of texts, such as a skill's **Examples** or a style guide's traits, is kept as an item.
- Any other text a type has no place for refuses the save. The message quotes the text, names the heading it is under and says what that section takes. It is the same in Studio, over the drive, and for an assistant.
- A synced file with such text stays on disk as its author wrote it, and the sync reports the text. Before, the next export replaced the file without it. When the entry has changed too, the file's text is kept as a conflict in the Inbox. Comments and a title above the sections stay in the file as well, and are not reported.
- Changing only a field of an entry keeps the text an earlier release stored with it.
- What the brain writes itself, such as a seminar's turns, is still fitted to the type. A model's stray remark or comment is left out and logged, and the job succeeds.
- A topic keeps a **Sources** section a person wrote. Only the source lists of old topics are left out.

Package authors: this also holds for your own types. A write is refused when `encode` leaves out words of the body it was given. Words it moves to the header count as kept. A generation's text is the brain's own and is fitted, unless its result says `bodyWrittenBy: "person"`. `entities.create` and `entities.update` take `bodyWrittenBy: "brain"` for content no person wrote.
