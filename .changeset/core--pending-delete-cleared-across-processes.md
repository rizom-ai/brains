---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A note deleted in the content repo and later created again under the same name is exported to its file again. Before, once the web process had pulled the deletion, that note's later saves were acknowledged without writing its file until the web process restarted, because only the worker learned that the deletion was done. A recorded remote deletion now lives in state both processes share, ends once its entity is deleted or created again, and lapses after an hour.

A post that gains a second inline image after its first was converted now has that image converted too, under the next free ID, instead of the job colliding on the first image's ID and reporting success with nothing converted. A conversion job in which no image could be converted now reports failure.
