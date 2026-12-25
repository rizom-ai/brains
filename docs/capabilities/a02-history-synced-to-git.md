---
id: A2
theme: Capture and retain what people know
title: Full history, synced to git
canDo: Have every change versioned and recoverable, and keep a copy of everything in a git repository they control
feature: "`directory-sync` with git history and remote sync"
packages:
  - "@brains/directory-sync"
bundles: [core]
docs: [docs/directory-sync-git]
maturity: Production
checkedAt: 0.2.0-alpha.1218 # A change to `groups` in a file is an ordinary change in the history. Stopping a startup batch observer leaves the import for the next boot. Loose note review: moving a note out of `note/` is an ordinary file move in the history. Project carrier review: an imported file still sets who carries a project; history and sync are unchanged.
---
