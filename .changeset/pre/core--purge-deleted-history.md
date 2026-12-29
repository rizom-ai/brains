---
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/paperstage": patch
"@brains/paperstage-intake": patch
---

An entity type can declare `deletedHistory: "purged"`: a deleted record's file then leaves the content repo's history too, not only its last commit. Directory sync takes every deleted file of such a type out of every commit of the branch and force-pushes over the remote head it has merged, once one was deleted `historyPurgeDelay` hours ago (24 by default), so a day's deletions are one rewrite. The reconciliation checkpoint is carried onto the rewritten commits, and the checkout's unreachable objects are pruned. Paperstage talks, the pictures drawn for them and claims purge their deleted history, and a deleted talk takes the drawings no other talk or set shows.
