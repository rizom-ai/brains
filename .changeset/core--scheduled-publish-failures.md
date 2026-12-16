---
"@brains/content-pipeline": patch
"@rizom/brain": patch
---

Scheduled publishing no longer loses track of an entry. A publish whose provider throws now lands in Failed with the reason, instead of staying queued and publishing unannounced at the next start. An entry that was sent but could not be marked published is never sent a second time: it is marked published on the next attempt or start, and a publish that was interrupted mid-send waits in Failed for its owner. An entry set back to draft, or published another way, leaves the queue and is not published when its time comes, and a published entry is never marked failed.
