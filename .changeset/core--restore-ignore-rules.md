---
"@rizom/brain": patch
---

Offline backups now preserve the instance's root `.gitignore` when present. Restoring a snapshot keeps both the default exclusions for secrets and local data and any rules the operator added. Check the ignore rules before adding a restored directory to Git, especially when restoring an older snapshot.
