---
"@brains/vault-sync": patch
"@rizom/brain": patch
---

A followed folder that you delete stays deleted.

- Before, a sync running at that moment could write into the folder and so make it again. `brain vault` then took it for still there and kept following. Files and the sync state are now only written into a folder that still exists, so following stops and says the folder is gone.
