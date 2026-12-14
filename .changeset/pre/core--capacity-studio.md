---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/plugins": patch
"@brains/studio": patch
---

Studio shows the capacity report under Brain → Capacity, for admins only: every limit with its setting, how much is in use, and where to change it, with a warning when a plugin did not report. Plugins can read the report through `capacity()` on their runtime.
