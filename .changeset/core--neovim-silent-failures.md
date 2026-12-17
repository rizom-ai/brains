---
"@rizom/brain": patch
"@brains/neovim-plugin": patch
---

Neovim checks the `brain` version before syncing, reports failed starts and stops trying automatically after repeated failures. Sync and deletion prompts offer No first. If you decline deletions, `brain vault` explains how to restart sync to review them again without running a second copy against the same folder.
