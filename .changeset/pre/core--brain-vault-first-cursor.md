---
"@rizom/brain": patch
---

`brain vault` no longer misses a change made in the brain right after its first sync: once it starts asking the brain for changes, it compares everything once, so a change made in between arrives within a moment instead of at the next half-hourly compare.
