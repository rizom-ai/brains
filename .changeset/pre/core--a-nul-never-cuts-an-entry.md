---
"@rizom/brain": patch
"@brains/entity-service": patch
---

Text with a hidden NUL character is no longer cut off. Text pasted from some programs holds one, and the brain answered that the entry was saved, then showed only what stood before it. Such a save is now refused in Studio, over the drive and when an assistant makes it, and the message says after which words the character stands. What the brain writes itself is kept whole, without the character. A search for text with a NUL works too.
