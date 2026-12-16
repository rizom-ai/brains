---
"@rizom/brain": patch
---

The job queue no longer grows without bound: finished jobs are deleted a week after they complete, and failed ones after thirty days (failed embedding jobs stay, because the index status reads them). A brain that was suspended or paused for longer than a job lease no longer runs the job it was in the middle of a second time and then restarts itself. After a rollback, or after a plugin is removed, the jobs only the newer version or the removed plugin could run no longer swallow new requests for the same work, and no longer make the pre-deploy backup refuse every later deploy as "not idle"; the backup names them and carries on.
