---
"@brains/job-queue": patch
---

When a handler succeeds but its result cannot be saved, the worker flags the job for reconciliation rather than scheduling the work again. A lost acknowledgement or failed progress notification no longer turns a recorded success into a handler failure.
