---
"@rizom/ops": patch
---

Stop `brains-ops bump` at a scoped pull request. It no longer merges its own dependency changes, deletes branches or reports deployment success from unrelated workflow runs. A successful command means the proposal is ready for independent review. Approved merges still use the fleet's automatic deployment workflows.
