---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Ship an opt-in `verify-origin.ts` check for dedicated origin certificates. Check the TLS listener through verified SSH for every configured hostname, with independently pinned CA and leaf fingerprints, exact names and an expiry margin. This does not issue certificates or activate the check on existing deployments.
