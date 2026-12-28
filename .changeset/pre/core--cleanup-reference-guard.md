---
"@brains/core": patch
"@brains/entity-service": patch
"@brains/conversation-service": patch
"@brains/job-queue": patch
"@brains/db": patch
---

Studio Cleanup and automatic cleanup now keep an older generated file or empty failed attempt if a saved chat or active job starts using it after review but before deletion. Private messages and job details stay private.
