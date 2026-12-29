---
"@rizom/brain": patch
"@brains/entity-service": patch
"@brains/contracts": patch
"@brains/content-pipeline": patch
---

A post, doc, link or other entry whose text opens with a `---` block keeps that block when its text is created or replaced, and when it is published. Before, a line naming a field the type no longer uses was dropped from such a block, text that opened with a horizontal rule and held a second one could not be updated, and a published post went out without the block.
