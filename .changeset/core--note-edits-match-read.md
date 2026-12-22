---
"@brains/core": patch
"@brains/ai-service": patch
---

Small edits to a note now match the text the brain reads, so adding a line at the end of a note or changing a field in its header works. An edit that fails names the text it did not find. The brain no longer says "Confirmation required" when there is nothing to approve: it requests the approval, or says that nothing is waiting.
