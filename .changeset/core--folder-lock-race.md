---
"@rizom/brain": patch
---

Two syncs of one folder started at once in the same process no longer both win its lock: they now take it one after another. Before, the second could read this process's id in the lock the first had just made, take it for one left behind, and take it over.
