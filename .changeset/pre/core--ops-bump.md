---
"@rizom/ops": patch
---

Add `brains-ops bump <repo> <cohort|handle> (--brain <version> | --site <version>)`: moves a cohort to a brain release or a user to a site release from a fresh worktree of `origin/main`, checks the release (and `--contains`), locks runtime images with a fresh Bun cache, merges the PR, watches Build, Reconcile and Deploy, and reads each instance's readiness.
