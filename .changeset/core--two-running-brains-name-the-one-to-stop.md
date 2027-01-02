---
"@rizom/brain": patch
"@rizom/ops": patch
---

After a deploy that was cancelled halfway, two brains can be running, and the next deploy stops. Its log said only "ambiguous runtime". It now names the container visitors reach and the one to stop, and gives the command: `docker stop --time 30 <name>`. The cancelled deploy's own log says the same. When the proxy names neither container, the log names both and says that either can be stopped. Deploy does not stop one itself, because it cannot tell a cancelled deploy from one that is still running.

In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts`, `deploy/scripts/keep-brain-config.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together, with `brain init . --deploy` or `brains-ops upgrade .` in a fleet repository.
