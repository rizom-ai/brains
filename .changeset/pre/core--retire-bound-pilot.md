---
"@brains/deploy-support": patch
"@rizom/ops": patch
---

Require a reviewed revocation on current main, drained workflows and explicit project and server IDs before retiring pilot users. Verify deletion by ID and retain the revoked record across retries. Replace handles-only confirmations with the exact confirmation printed by preview.
