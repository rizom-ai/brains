---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A note deleted in the content repo and later created again under the same name is exported to its file again. Before, once the web process had pulled the deletion, that note's later saves were acknowledged without writing its file until the web process restarted, because only the worker learned that the deletion was done. A recorded remote deletion now lives in state both processes share and holds back the entity's exports as long as the batch holding its delete job is queued or running, however long that takes; it ends when that batch ends, when the entity is deleted or created again, or when no batch for it was ever queued.

A post that gains a second inline image after its first was converted now has that image converted too, under the next free ID, instead of the job colliding on the first image's ID and reporting success with nothing converted. A post whose cover URL changes after its cover was converted likewise gets the new cover under the next free ID instead of failing on the old one's. A conversion job in which no image could be converted now reports failure.
