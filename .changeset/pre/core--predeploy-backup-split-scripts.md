---
"@rizom/brain": patch
"@rizom/ops": patch
---

Generated deploy repos get the predeploy backup as four scripts: `create-predeploy-backup.ts` plus its `predeploy-backup-capture.ts`, `predeploy-backup-remote-steps.ts` and `predeploy-backup-report.ts` parts. `brain init --deploy` and `brains-ops init`/reconcile write all four. The backup itself behaves as before; the program it sends into the runtime is now the standalone `predeploy-backup-capture.ts` rather than the whole script.
