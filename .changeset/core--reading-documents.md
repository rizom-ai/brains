---
"@rizom/brain": patch
---

Uploaded documents are found by their text. A background job reads each uploaded PDF's pages or EPUB's sections, up to 200, once per file; search, Chat and embeddings use that text, and Studio's details panel says how far it was read. Documents stored before this are read once at startup. Entity types declare it with `readText` on `defineEntity`.
