---
"@brains/utils": patch
"@brains/recurring-checks": patch
"@rizom/brain": patch
---

An alert you dismiss stays dismissed when the brain is still sending it at that moment. Before, the send finishing put it back in the inbox.

`@brains/utils/state-machine` declares a state machine as data, and `@brains/utils/write-stored` changes a stored value only over the version it was made from.
