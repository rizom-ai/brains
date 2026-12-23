---
"@rizom/brain": patch
---

A live backup now checks for separate mounts covering individual instance files such as `brain.yaml` and `.gitignore`. If the mount table is unavailable, it stops rather than capturing an unverified snapshot.
