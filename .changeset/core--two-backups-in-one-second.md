---
"@rizom/brain": patch
"@rizom/ops": patch
---

Two pre-deploy backups for the same version in the same second now both succeed. A snapshot is named after the second it was made in, so the second one found its name taken, and the deploy stopped with exit 1 and no message. It now waits for the next second. In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts` with `brain init . --deploy`, or `brains-ops upgrade .` in a fleet repository.
