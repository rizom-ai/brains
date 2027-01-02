---
"@rizom/brain": patch
"@brains/entity-service": patch
"@brains/plugins": patch
---

An image or PDF you make private stays private when something else was changing it at that moment. A new file arriving over the drive, or a description the brain was writing, could be saved on an older reading of the image and put its earlier visibility back, so that everyone could see it again. Such a save is now refused: the drive answers that the file changed, and the brain reads the image again before it writes. The same holds for an image you took away from a group.
