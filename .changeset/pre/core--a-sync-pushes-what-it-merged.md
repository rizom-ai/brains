---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A sync now also sends what it merged, and what somebody changed by hand in the content folder, to the repository. Both stayed on the server until another entry was changed in the brain, so the backup and colleagues missed them and nobody was told. When the repository does not take them, what the sync brought in is still imported, the Sync page says why, and the next sync tries again.
