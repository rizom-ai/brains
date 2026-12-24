---
"@brains/ai-service": patch
"@rizom/brain": patch
---

When the assistant proposes two different actions with the same tool, you can now approve or cancel each one separately. For example, a request to save two notes can offer both notes for review. Retrying the same action in that step does not add a second approval. Outgoing messages to other Brains still need a decision for each send.
