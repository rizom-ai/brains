---
"@rizom/brain": patch
"@rizom/ops": patch
---

The workflow log of a failed deploy no longer holds sign-in links, visitors' addresses or what people wrote. Kamal prints the whole log of a brain that did not become healthy, with the first owner's setup link in it, and the last step printed the proxy's requests. In a public repository anyone can read that. The log now has what Kamal did, what the brain itself says when it gives up, the state of each container, and the proxy's own messages. Tokens, keys, cookies, e-mail addresses and IP addresses are replaced. The rest stays on the server, and the log gives the command to read it there. A backup that fails on a broken image or PDF counts the entries that use it and no longer names them in the log; their names are on the server in `/opt/brain-state/backups/asset-verify.json`. The weekly `Directory Sync Stress` workflow of a fleet no longer uploads the smoke brain's log as an artifact, which anyone can download from a public repository. It prints the command that reads it on the server.

In an existing deployment, run `brain init . --deploy` (or `brains-ops upgrade .` in a fleet repository) to take over `.github/workflows/deploy.yml`, `deploy/scripts/deploy-log.ts`, `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-report.ts` together. If the repository is public, delete the logs of earlier failed deploys and the artifacts of earlier stress runs.
