---
"@rizom/brain": patch
---

A file of a type that keeps its bytes as an asset, such as a drawn paperstage piece, now imports from the content repo: its bytes are read as bytes instead of as text, so a piece restored or added in git appears on the site.
