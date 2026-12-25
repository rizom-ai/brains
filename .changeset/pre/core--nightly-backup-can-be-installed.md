---
"@rizom/brain": minor
"@rizom/ops": minor
"@brains/core": patch
"@brains/studio": patch
---

The generated Deploy workflow now sets up live and nightly backups, which before needed scripts that nothing could run. With the repository variable `BRAIN_VOLUME_DEVICE` the first deploy puts a new server's data on a backup volume; `move_to_backup_volume` on a dispatched Deploy does it for a brain that already runs; `BRAIN_NIGHTLY_BACKUP` installs the nightly backup. New instances' `.env.schema` names the settings it needs. Run `brain init . --deploy` to update the workflow of an existing instance.

A brain with nightly backups warns when the newest stored backup is more than 50 hours old. Studio Home tells an admin from when it is, and so does the log. `/health/operate` lists the check as `warning`, a new status that leaves the brain operational and the answer 200, so a deploy still goes out; `brains-ops verify-user` prints it. The nightly backup is not installed for a brain with Matrix, which no backup covers yet.

A second deploy waits for the one that is running, instead of failing on its locks.
