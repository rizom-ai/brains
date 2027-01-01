---
"@rizom/brain": patch
"@rizom/ops": patch
---

A deploy can now repair a brain, and a failed deploy can be run again. Before, one failed first deploy blocked every later one with "persistent state exists without an identifiable runtime", and a brain that was unhealthy or kept restarting could not be deployed over either. The pre-deploy step now copies such a brain's files as they are, compares the copy with them, and lets the deploy continue. It still stops when the files cannot be copied, and never lets failed repairs push out the last snapshot of a healthy brain.

A failed deploy also no longer leaves the old brain with the new `brain.yaml`, on which it could fail at its next restart: Deploy puts the old file back. In an existing deployment, run `brain init . --deploy` (or `brains-ops upgrade .` in a fleet repository) to take over `.github/workflows/deploy.yml`, `deploy/scripts/keep-brain-config.ts`, `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together.
