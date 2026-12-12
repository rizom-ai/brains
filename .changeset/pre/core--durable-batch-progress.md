---
"@brains/job-queue": patch
"@rizom/brain": patch
---

Keep new batch status and routing information in the queue database across restarts and web/worker processes. Directory sync can resume following an import after restart. Progress updates use persisted counts instead of rereading every child.

The migration leaves existing jobs running. Batches started by the old code still lose their in-memory tracking on restart.
