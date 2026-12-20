---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

A brain without a Git content repository can redeploy after a verified backup. The snapshot includes the local content directory in `content.tar`, even when empty. A missing configured checkout or a failed Git verification still stops the deploy.
