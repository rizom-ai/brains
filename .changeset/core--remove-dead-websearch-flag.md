---
"@brains/ai-service": patch
"@brains/core": patch
"@rizom/brain": patch
---

The AI `webSearch` setting is removed. It set an Anthropic provider option the SDK does not read, so it never searched the web. No brain behaves differently.
