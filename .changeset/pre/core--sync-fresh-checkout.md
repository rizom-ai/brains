---
"@rizom/brain": patch
---

A new brain starts when its content folder is still empty, including when that folder is its own disk or sits inside another Git project. Startup no longer fails with "not a git repository" or "HEAD" before the folder is first cloned; the brain clones it and carries on.
