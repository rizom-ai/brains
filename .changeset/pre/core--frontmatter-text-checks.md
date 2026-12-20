---
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/content-pipeline": patch
"@brains/image": patch
"@brains/core": patch
"@rizom/brain": patch
---

Publishing an entry, changing its queue status or setting a cover or social image now leaves a block of example fields at the start of the body untouched. Only the entry's own fields change.
