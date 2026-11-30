---
"@brains/book": minor
"@brains/document-plugin": minor
"@brains/contracts": minor
"@brains/plugins": minor
"@rizom/brain": minor
---

A public book's EPUB is kept as a document. The book makes it when the book or one of its sections changes, over one document per book, and the site build carries the kept file instead of rendering one; a book whose EPUB is not kept yet offers no download until the build after it is. An attachment provider may name what its output depends on (`key`), a document attachment may be an EPUB, and a media provider can read a container's members as stored. A brain composed with `book` needs `document` beside it.
