---
"@rizom/brain": patch
---

A brain that starts fresh from its content repository keeps the peers its agent files approve. The one-time carry-over of approvals into runtime state ran after the startup import had already corrected each imported entry to discovered, so it found nothing to carry over. Correcting an entry now waits for the carry-over.
