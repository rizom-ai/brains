---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/site-composition": patch
"@brains/app": patch
---

Make `EntityLifecycle`, `entityLifecycleSchema` and `lifecycleStepsFrom` patch-stable on `@rizom/brain/services`. Keep instance content definitions and validation in the runtime without exposing them in the site SDK.
