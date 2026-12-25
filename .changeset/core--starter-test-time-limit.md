---
"@rizom/brain": patch
---

The test in a new service, entity or interface package (`brain package create`) has a minute to run. It starts a brain, which on a busy machine or a small CI runner could take longer than Bun's default 5 seconds and fail the test.
