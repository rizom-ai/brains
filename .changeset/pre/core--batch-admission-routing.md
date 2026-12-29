---
"@brains/job-queue": patch
"@rizom/brain": patch
---

Reject new batches during shutdown and finish admitted enqueues and registrations before closing the queue. Deliver completion and failure events to visible batches even when a silent job was queued first and reused.
