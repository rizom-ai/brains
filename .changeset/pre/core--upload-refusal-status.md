---
"@brains/studio": patch
"@rizom/brain": patch
---

Studio's upload answers a file its type refuses, such as a file that is not what its name says, with 422 and the reason instead of 500.
