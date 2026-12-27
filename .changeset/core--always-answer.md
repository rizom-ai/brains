---
"@rizom/brain": patch
"@brains/ai-service": patch
---

A chat question that needs many lookups now always gets an answer. The brain used to stop without a word when it ran out of steps; it now keeps the last step for its reply and says what it could not do or check.
