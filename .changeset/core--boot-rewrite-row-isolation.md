---
"@brains/entity-service": patch
"@brains/core": patch
"@rizom/brain": patch
---

A brain now starts even when one stored entity cannot be rewritten without its retired fields. That entity is skipped and named in the log, keeps reading as before, and the rest are rewritten; the brain logs how many were skipped.
