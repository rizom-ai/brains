---
"@brains/core": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

When a background job that derives content expires or stops, the brain now asks the model to stop too. A cancelled attempt that finishes late no longer starts applying its results.
