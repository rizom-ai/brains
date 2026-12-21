---
"@rizom/brain": patch
---

`brain backup --stopped` now backs up a brain scaffolded by `brain init`: its `seedContentPath: ./seed-content` setting no longer refuses the backup. A brain without a domain in `brain.yaml` backs up, restores and is approved without `--domain`; its `BRAIN_ENCRYPTION_KEY` fingerprint identifies it, and a snapshot of a brain with a domain still needs that domain. After a crash, `--ignore-stale-heartbeat` continues past the dead brain lease, as for the `assets:*` commands; a fresh lease still refuses, and the snapshot leaves the dead lease out. Refusals now name the setting, variable or path at fault.
