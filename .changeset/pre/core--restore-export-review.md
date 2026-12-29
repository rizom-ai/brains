---
"@brains/directory-sync": patch
"@rizom/brain": patch
---

Run `brain recovery exports` to review pending file writes and deletions against a restored checkout before startup. When exports are pending, `brain recovery approve` requires the current `--reviewed-exports` fingerprint. Review leaves files, Git and pending exports unchanged.
