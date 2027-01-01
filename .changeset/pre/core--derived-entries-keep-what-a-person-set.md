---
"@brains/entity-service": patch
"@brains/assessment": patch
"@brains/series": patch
"@brains/social-media": patch
"@brains/topics": patch
"@rizom/brain": patch
---

An entry the brain derives stays as a person left it. Before, a series, skill, SWOT or social post that its owner made private was public again, with new AI text over theirs, as soon as something it is derived from changed. A skill written by hand was overwritten the same way.

- Once somebody edits a derived entry, or changes who may read it, the brain no longer rewrites it, reopens it or deletes it. An entry made by hand is never rewritten.
- To have the brain derive such a skill or SWOT again, delete it: a new one comes at the next change it is derived from.
- A series without public posts is still removed, also when its text was edited, except a private one that was made by hand or still has posts.
- A topic made private no longer stops the brain from finding new topics.
- No model is asked for a SWOT or a social post that would not be kept.
