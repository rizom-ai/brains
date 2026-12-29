---
"@rizom/brain": patch
"@brains/job-queue": patch
---

Typecheck both source and tests with `bun run check` in new package starters. Explain where to configure a missing AI model before CLI boot, and stop quietly when a CLI command never started the job worker.
