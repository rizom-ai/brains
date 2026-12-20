---
"@rizom/ops": patch
---

`brains-ops images:lock` keeps a runtime lock an earlier Bun resolved as the record of the image built from it, instead of failing the run on the fleet's Bun 1.4.0 locks. A build from such a lock is refused with the remedy: remove it and lock it again with Bun 1.5.0.
