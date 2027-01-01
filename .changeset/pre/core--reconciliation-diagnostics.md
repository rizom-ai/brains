---
"@brains/app": patch
"@brains/job-queue": patch
"@rizom/brain": patch
---

Run `brain diagnostics reconciliation` to list jobs that need an external check before retrying. The report shows only job IDs, types and timestamps without starting a worker.
