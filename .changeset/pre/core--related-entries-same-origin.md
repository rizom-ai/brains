---
"@brains/studio": patch
---

Studio's related-entries search now refuses cross-site and non-JSON requests, like every other Studio write route. Another site can no longer make a signed-in member's browser run these searches.
