---
"@brains/core": patch
"@rizom/brain": patch
---

`system_convert-links` sees every entry its admin caller may see. It listed entries without a scope, which the entity service reads as public only, so on a team brain it found none of the links that sit in team-only notes and reported nothing to convert.
