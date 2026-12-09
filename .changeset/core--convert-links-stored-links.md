---
"@brains/core": patch
"@rizom/brain": patch
---

The link conversion (`system_convert-links`) no longer rewrites a link that is part of what an entry stores, such as an item in a FAQ's list of sources. A link is converted only when the entry still reads back with it converted. A confirmed conversion now names any entry that refused its rewrite, and still writes the others.
