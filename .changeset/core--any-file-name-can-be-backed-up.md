---
"@rizom/brain": patch
---

One file name no longer stops a brain's backups. A note whose name holds a colon or a backslash, such as `2026: Q1 plan.md`, was imported like any other, but from then on every nightly backup failed, and the message did not say why. Backups now keep such files. A symbolic link in the content is kept as a link; what it leads to is not in the recovery point. Where the backup still has to refuse a file, such as a link in `src/` or a name that is not UTF-8, it names it.

If Studio says that backups have stopped, upgrade and the next nightly backup runs again. A recovery point that holds a link can be listed and restored only from this release on.
