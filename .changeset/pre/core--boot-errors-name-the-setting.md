---
"@rizom/brain": patch
---

A setting that does not validate at start prints one line naming it as you wrote it, such as `BRAIN_ENCRYPTION_KEY` or `modelRuntime.url`, instead of raw JSON, and is no longer reported as a failed migration. A model with an unsupported provider prefix, such as `mistral:large`, says so and lists the supported providers. Errors in the log show their message and the first lines of their stack, without pages of bundled source code.
