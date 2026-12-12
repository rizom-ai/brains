---
"@brains/app": patch
"@brains/core": patch
"@brains/job-queue": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

Keep batches in progress until every requested operation settles. Concurrent app starts now share one boot, and failed startup releases peer subscriptions. Shutdown drains projection and startup-content work before closing its dependencies and runs all plugin cleanup callbacks even if one fails.
