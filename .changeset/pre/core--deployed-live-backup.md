---
"@rizom/brain": patch
"@rizom/ops": patch
---

`brain backup --live --runtime /app` backs up a deployed brain while it runs, when the directories its deploy configuration mounts share one btrfs subvolume. A separate container from the brain's own image runs it without network access or extra privileges, and the recovery point restores like any other. Unknown storage refuses by name, and a brain with Matrix is not supported yet. The deploy image now includes `btrfs-progs`. Deploys do not create such a volume yet.
