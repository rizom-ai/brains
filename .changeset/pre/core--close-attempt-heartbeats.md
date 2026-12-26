---
"@brains/job-queue": patch
---

Stop renewing a job's lease when its queue closes, even if the handler ignored shutdown. Let an in-flight renewal finish before closing the database and leave the abandoned attempt for recovery.
