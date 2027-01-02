---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A new brain whose content repository has no `main` branch now says so. Older repositories often use `master`. Before, the brain started and reported itself as healthy, but syncing was missing altogether: entries were written to no file and no repository, and only the log said why.

The brain now keeps its files as usual and runs without Git. **Settings → Sync**, the sync status and the health check say that the repository has no such branch and name the ones it has. Set `git.branch` in `brain.yaml` to the right one and restart.
