---
"@rizom/brain": patch
"@brains/content-pipeline": patch
---

An entry is no longer sent twice when two publishes of it overlap, as with a double "Publish now" or a direct publish that lands on the queue's turn. The second is told a publish is already under way and sends nothing, and an entry published another way while its media was being prepared is not sent again.
