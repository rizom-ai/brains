---
"@brains/studio": patch
"@rizom/brain": patch
---

Studio's desktop navigation keeps its current-page mark on the section you are in. Opening another section to look at its list no longer moves the mark there, and the collapsed rail points at the section you are in. The current section carries `aria-current="page"`.
