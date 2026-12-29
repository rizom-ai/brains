---
"@rizom/brain": patch
---

`brain restore` now blocks startup, workers, tools and Git transfers in the new copy. After isolating the original and reconciling access, deletions, deliveries and Git changes, run `brain recovery approve <snapshot-id> --domain <domain> --reconciled` in the restored directory. Approval does not start the brain.
