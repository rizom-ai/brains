---
"@brains/ai-service": patch
"@brains/app": patch
"@brains/core": patch
---

Add `modelRuntime.prepareAnchorChat` for dedicated loopback models with prompt caching. When enabled, the Brain prepares the Admin Anchor’s Chat instructions and tool definitions in the background at startup without submitting a question or running any tool. Off by default.
