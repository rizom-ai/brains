---
"@brains/job-queue": patch
"@brains/entity-service": patch
"@brains/core": patch
"@brains/recurring-checks": patch
"@rizom/brain": patch
---

Background work recovers better when something goes wrong halfway.

- A batch of jobs whose start broke off reports that it failed. Before, its progress could stay open forever.
- Topics, summaries and other derived entries no longer restart from scratch when the brain checks on them at the moment one finishes.
- A sync that could not queue all its files stops holding derived entries back at once, instead of after half a minute.
- The health page shows a derivation that was stopped for repeating itself as soon as it is stopped, not after a restart.
- A brain that was frozen for over a minute registers its database again when it wakes. If a maintenance command took the database meanwhile, the brain stops instead of writing alongside it.
- A git process that keeps crashing is restarted after ever longer waits, and after three restarts within an hour the brain exits so its host can restart it whole.
- Stopping the brain also stops a recurring check that was still waiting to be queued.
