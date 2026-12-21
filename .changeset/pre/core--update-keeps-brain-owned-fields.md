---
"@rizom/brain": patch
"@brains/core": patch
"@brains/entity-service": patch
"@brains/plugins": patch
---

`system_update` now leaves the fields the brain owns as stored in every operation. A fields operation already refused one; an `edits`, `content`, `document` or `source` operation is now refused too when the text it would store changes a field a schema marks as provenance or hidden, in the frontmatter or in a body read as fields, such as an agent's about and skills. The refusal names the fields and nothing is written. An update that leaves them as stored, such as a rewrite of an agent's notes, is saved as before.
