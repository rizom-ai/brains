---
id: A2
theme: Capture and retain what people know
title: Full history, synced to git
# An audience written back during import stays in the same Markdown file tracked by Git.
canDo: Have every change versioned and recoverable, and keep a copy of everything in a git repository they control, which they can change in Studio
feature: "`directory-sync` with git history and remote sync"
packages:
  - "@brains/directory-sync"
bundles: [core]
docs: [docs/directory-sync-git]
maturity: Production
# Retrying a watcher status write no longer queues another import. Git history and sync are unchanged.
checkedAt: 0.2.0-alpha.1352 # Small sync and storage faults review: a brain with content fills an empty local repository with that content, and a host at an http address is named as the reason no token is sent; syncing is otherwise unchanged. Push after a merge review: a sync also pushes what it merged and what was changed by hand, where that waited for the next change in the brain. Both sides changed review: a pull keeps the brain's version of every text file both sides changed, and the repository's goes to the Inbox or is named under Settings → Sync; the history holds both. Long name review: one entry that cannot be written no longer stops the history of the others, and Settings → Sync names it. Section pages review: Settings → Sync now says at the top how it stands, and Settings repeats it when syncing stopped; syncing and history are unchanged. One place per page review: the page is now Settings → Sync; syncing and history are unchanged. Packed history review: the brain joins the small files Git keeps for each commit into packs, at most once an hour; no commit or content file changes. Connect in one step review: Studio's GitHub form checks the repository and token as part of connecting instead of as a separate step first, and shows by itself when a sync is done; syncing works as before. The owner can move a brain to another private repository in Studio; it gets the full history before the brain leaves the former one, which stays as it is. A first connection interrupted halfway goes on after a restart, and sync resumes by itself once the disk can be written again; the history and its copy are unchanged. Project carrier review: an imported file still sets who carries a project; history and sync are unchanged. A change to `groups` in a file is an ordinary change in the history. Stopping a startup batch observer leaves the import for the next boot. Loose note review: moving a note out of `note/` is an ordinary file move in the history. Entries from a shared copy review: an entry the brain writes from what another brain shared or answered stays in this brain, off public pages and out of published posts, until an admin allows it; what this capability offers is otherwise unchanged.
---
