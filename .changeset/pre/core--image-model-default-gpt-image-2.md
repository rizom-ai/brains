---
"@brains/ai-service": patch
"@rizom/brain": patch
---

Images are generated with `gpt-image-2` when `imageModel` is not set. OpenAI retired the old default, `gpt-image-1.5`, so every brain without an `imageModel` failed to generate images.
