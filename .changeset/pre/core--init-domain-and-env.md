---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

`brain init` asks for a production domain instead of inventing one from the directory name. You can leave it blank for local use. Setup now explains the encryption key and Git sync token, `brain package create site` requires a scoped name that the brain can load, and diagnostics help lists both `search` and `usage`.
