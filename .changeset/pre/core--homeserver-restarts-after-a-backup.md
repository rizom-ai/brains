---
"@rizom/brain": patch
"@rizom/ops": patch
---

The Matrix homeserver starts again by itself after a deploy. The pre-deploy backup asked it for a backup with `docker kill --signal USR2`. Docker takes that for a manual stop, so it no longer started the homeserver when it crashed. Nobody could use the brain's rooms until someone started it. The server now sends the signal to the process itself.

In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together, with `brain init . --deploy` or `brains-ops upgrade .` in a fleet repository. After the next deploy, run `docker restart <service>-matrix` once on each server with a homeserver: Docker forgets the earlier signal only then.
