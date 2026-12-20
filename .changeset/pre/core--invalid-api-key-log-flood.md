---
"@brains/ai-service": patch
"@brains/core": patch
"@brains/entity-service": patch
"@brains/image-plugin": patch
"@brains/job-queue": patch
"@brains/plugins": patch
"@brains/profile": patch
"@brains/topics": patch
"@brains/utils": patch
"@rizom/brain": patch
---

When an AI provider rejects a key, the brain logs one actionable warning, backs off requests using that credential, and reports degraded operational health without taking the site offline. A replacement key can be used immediately, and a successful retry clears the warning.
