---
"@rizom/brain": patch
---

File sync no longer stops for good once more than about a thousand saved changes are waiting to be written to files. Before, the brain kept rewriting the files but could never record them as written, so the backlog never cleared and every pass slowed the brain down.
