---
"@brains/ai-service": patch
"@rizom/brain": patch
---

Restore the `getGuestSourceCards` import in the turn processor, which the merge of the turn-processor split dropped, so `@brains/ai-service` typechecks again.
