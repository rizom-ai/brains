---
"@brains/content-pipeline": patch
"@rizom/brain": patch
---

Scheduled publishing no longer loses track of an entry. A publish whose provider throws now lands in Failed, instead of staying queued and publishing unannounced at the next start; what the provider threw goes to the log, not the board. An entry that was sent but could not be marked published is never sent a second time: it is marked published on the next attempt, and a publish whose process stopped mid-send waits in Failed for its owner once that process is known to be gone, so a process starting beside one that is still publishing leaves it alone. An entry set back to draft, or published another way, leaves the queue and is not published when its time comes, and a published entry is never marked failed.
