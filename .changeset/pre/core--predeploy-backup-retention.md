---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

The pre-deploy snapshot now keeps the five most recent verified snapshots by capture time. Before, it sorted them by name, which starts with the target commit hash, so it could delete the newest snapshots and keep older ones. A capture that fails or is interrupted now removes its own `.incomplete` copy, and the next capture removes any copy left by a run that crashed. A second capture started on a server while one is running now stops with "another capture is running on this server".
