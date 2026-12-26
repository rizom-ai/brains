---
"@rizom/brain": patch
"@brains/app": patch
"@brains/job-queue": patch
"@brains/utils": patch
---

A key under `plugins` in `brain.yaml` that names no capability or interface of the brain, such as a misspelled one or one a release removed, is now named in the log at start, with the near name if there is one. The brain still starts and ignores the settings, as before. `jobQueue.slots` does the same for a job type the brain does not have, and the existing warning for `add` and `remove` now also reaches the log of a brain started with the published `brain start`.
