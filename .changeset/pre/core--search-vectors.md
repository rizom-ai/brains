---
"@brains/contracts": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@rizom/brain": patch
---

Searching connected brains costs the brains you ask less: when both brains use the same embedding model, the brain asked compares meaning directly instead of embedding your words again.

- Your brain embeds your words once per search across brains, and only when at least one brain will be asked. It sends that vector beside the words to every brain it asks.
- The vector is of exactly the words sent, at most 500 characters: what you typed, or for Related across brains the note's title and opening. It is never the stored meaning of a whole note.
- A brain on the same model, size and prompt revision compares the vector and makes no embedding call of its own. Any other brain, including one from before this release, searches your words as it did.
- The brain asked still sets its own limits: 60 searches an hour from one brain, the daily budget, and `busy` past either.
- If embedding fails or is slow, your brain sends the words alone, and the search goes on.
