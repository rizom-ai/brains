---
"@rizom/brain": minor
---

A deployed brain can be restored on a new server from a nightly backup. `deploy/scripts/place-restored-brain.ts` puts a restored and approved brain into the directories a deploy mounts, checks every file, and refuses a server that already holds a brain. The deployment guide has the whole procedure. Run `brain init . --deploy` to add the script to an existing instance.
