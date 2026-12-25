---
"@rizom/brain": minor
---

A deployed brain can be restored on a new server from a nightly backup. `deploy/scripts/place-restored-brain.ts` puts a restored and approved brain into the directories a deploy mounts, checks every file, and refuses a server that already holds a brain. The first deploy after it needs no exception: the predeploy backup recognizes data that is still exactly what was placed, names the recovery point and lets the deploy go on. `brain restore` writes `recovery-point.json` for this. The deployment guide has the whole procedure. Run `brain init . --deploy` to add the script to an existing instance.
