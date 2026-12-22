---
"@rizom/brain": patch
"@brains/image": patch
"@brains/site-builder-plugin": patch
"@brains/paperstage": patch
"@brains/conversation-memory": patch
"@brains/note": patch
"@brains/web-chat": patch
"@brains/series": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/core": patch
---

A body that opens with a `---` line is no longer read for a header in the last places that still looked for one. A site page takes its cover and Open Graph images from an entry's fields, not from a block its body opens with. `system_create` of a paperstage from written text or from a deck keeps a body's opening block as text unless the caller says the content is a whole document. Memory excerpts and the action-item and claim lists no longer cut the text between two horizontal rules. A generated note whose body opens with a block of `key: value` lines or a rule keeps it as its text. Interface and projection entity reads now offer `getEntityReadForm`, so the web chat's Ask copy and series descriptions read the style guide in the form its type's reads hold it. The unused `shell:base-entity-display` template is removed.
