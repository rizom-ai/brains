---
"@rizom/brain": patch
"@rizom/ops": patch
---

Deploy projects gain `deploy/scripts/prepare-brain-volume.ts`. Run by an operator before a new server's first deploy, it formats an empty extra disk as btrfs and keeps the brain's durable directories in one subvolume, which `brain backup --live --runtime` needs. It refuses a disk that holds anything and a server that already has a brain. If the disk is missing after a reboot, Docker stays stopped instead of starting the brain on empty directories. No deploy runs it on its own.
