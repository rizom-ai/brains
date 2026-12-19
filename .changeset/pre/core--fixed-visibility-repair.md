---
"@rizom/brain": patch
---

A brain character stored as shared or restricted before it became always public is now moved to public at startup, through an ordinary update, and its file is rewritten to match. Before, Studio saves and imports of that record were refused until someone edited the file by hand. The same applies to any entity type with a `fixedVisibility`.
