---
"@brains/auth-service": patch
---

When the web server and worker start together for the first time, both use the signing key saved for each purpose. A failed write can be retried without restarting the process.
