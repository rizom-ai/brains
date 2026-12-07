---
"@brains/vault-sync": patch
"@rizom/brain": patch
---

A file moved in a synced folder or vault while a sync is reading it is no longer mistaken for a deletion.

- Before, the sync could list the folder before the move and read it after, see the old file gone with no new one, and hold its deletion for your yes, or stop with an error. It now leaves a file that went away while it was being read to the next sync, which the move itself starts, and which moves the entry in your brain.
