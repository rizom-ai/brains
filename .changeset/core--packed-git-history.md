---
"@brains/directory-sync": patch
"@rizom/brain": patch
---

Pack a brain's Git history. Git keeps a few small files for every commit, and a brain never joined them, so they piled up: one brain with 118,000 commits held 450,000 files, 1.8 GB for 73 MB of history, and could not be backed up. After a sync or commit, at most once an hour, the brain now joins them when there are 1,000 or more. No commit changes. Syncs and commits wait meanwhile, usually a few seconds; the first time takes minutes on a brain like that one.
