---
"@rizom/brain": patch
---

Renaming a file in the content repository or the synced directory now renames its entry. Its comments, and everything else kept for the entry, move with it instead of being deleted. A file renamed and edited in the same pull counts as a rename when Git recognizes it as one.
