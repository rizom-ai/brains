---
"@rizom/brain": patch
---

Renaming a file in the content repository or the synced directory now renames its entry. Its comments, and everything else kept for the entry, move with it instead of being deleted. The file has to hold exactly what it held before: a file renamed and edited in the same sync is still a removed entry and a new one, and the comments on it are removed.
