---
"@brains/entity-service": patch
"@brains/core": patch
"@rizom/brain": patch
---

A brain now starts even when one stored entity cannot be rewritten without its retired fields. That entity is skipped and named in the log, keeps reading as before, and the rest are rewritten; the brain logs how many were skipped. A failure while bringing stored entities to their current form after startup content is in place is also logged without holding the brain back: its defaults are still created and the site, onboarding and other plugins that wait for startup content start as usual.
