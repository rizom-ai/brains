---
"@brains/auth-service": patch
"@brains/content-pipeline": patch
"@rizom/brain": patch
---

After a local restore, approving startup no longer restarts queued publications or unfinished invitation emails. Saved publication receipts are recorded without resending. Check the provider before retrying a failed publication or resending an invitation individually.
