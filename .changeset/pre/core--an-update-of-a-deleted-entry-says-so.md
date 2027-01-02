---
"@rizom/brain": patch
"@brains/entity-service": patch
---

A change that reaches an entry just after it was deleted or renamed is no longer reported as saved. Background work that updates an entry, such as keeping a book's EPUB or a plugin of your own, could write at the moment someone deleted it. The text went nowhere, the answer said it was saved, and the log kept repeating that a file could not be written.

Such a write now fails with "Entity not found", as it already did when the entry was gone before it began. A plugin that creates or replaces an entry in one call (`upsertEntity`) gets the entry created.
