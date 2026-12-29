---
"@rizom/brain": patch
---

An imported deck keeps a `<` in its titles and words as written. A slide titled `Plans <b>` or a line with `a < b` no longer shows `&lt;` in the editor's outline and screen picker; only `<!--`, which could start a stage direction, is still neutralized. This comes with paperstage 0.15.1.
