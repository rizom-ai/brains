---
"@brains/ai-service": patch
---

Keep search near the question for local Admin and Trusted calls, without requiring a lookup. If the local model stops without text or a tool call, let it retry once with the same choice of answering or using a tool. Keep provider declines separate from empty replies.

Narrow fallback citations when a broad search and the answer both name the subject of the leading result. Keep explicitly cited sources, direct reads and separate searches.
