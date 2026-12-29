---
"@rizom/brain": patch
---

`brain vault <folder>` now keeps following the brain after the first sync, until it is stopped with Ctrl+C: changes made in the brain arrive within a moment, a saved file goes up once it has not changed for two seconds, a file deleted in the folder is deleted in the brain, and a note renamed in the folder (while following, or between runs) is renamed in the brain, keeping the entry. Everything is compared every 30 minutes. While the brain is away it is asked again, and what was saved meanwhile goes up once it answers. `--once` still syncs once and exits. Only one `brain vault` syncs a folder at a time.
