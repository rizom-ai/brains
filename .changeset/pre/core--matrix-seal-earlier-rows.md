---
"@brains/plugins": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A brain whose Matrix keys were stored before it encrypted them, as on releases from alpha.875 to alpha.888, works again. Its Matrix page and account lookup failed, its people got no "your brain" device, and its bot ran without encryption, because the brain refused every row that wasn't encrypted. matrix-server now reads such a row once and saves it back encrypted straight away. The shell's sealer gains `isSealed`, so the owner of stored data can find rows written before encryption. Opening a value that isn't sealed still fails.
