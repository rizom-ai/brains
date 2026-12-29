---
"@rizom/brain": patch
---

Saving an opportunity works on a running brain. Before, every new opportunity was refused because its check looked for fields the brain never handed it; the status rules (a passed opportunity names why, a submitted one says when) are now checked with the record's fields.
