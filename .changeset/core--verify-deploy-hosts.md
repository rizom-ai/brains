---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Require an enrolled server identity for unattended deployments, backup, watchdog and stress checks. Server creation moves to a separate, explicitly confirmed workflow. Before adopting the new deployment files, configure HCLOUD_PROJECT, review the operator-owned host pins and migrate customized hooks and maintenance workflows. An unenrolled target fails closed.
