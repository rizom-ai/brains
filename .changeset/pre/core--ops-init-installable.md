---
"@rizom/ops": patch
---

A repo scaffolded by `brains-ops init` now installs. Its `package.json` declared `@brains/utils` as `workspace:*`, a package that exists only inside the brains monorepo, so `bun install` failed in every new repo and with it every scaffolded workflow. The scaffold no longer declares it; nothing in the repo used it. An existing repo that still has the line keeps it: remove `"@brains/utils": "workspace:*"` from its `package.json`.

The operator playbook a pilot repo gets now matches the CLI. Its offboarding example showed `sunset:alice,bob`, which apply refuses; it now shows the form the dry run prints, `sunset:<project>:<handle>=<server-id>,...`. It said `brains-ops bump` merges the PR and reports the deploys; `bump` only opens the PR, and the playbook now says so.

`brains-ops init` and `brains-ops upgrade` now say which scaffold files they kept. A file that is neither this version's copy nor one an earlier version generated is left as it is, because it may hold the operator's edits, so it took no later changes, silently: `verify-runtime-image.ts`, the offboard-backups workflow, the Varlock action and the docs among them. Each kept file is now listed, as is a `packageManager` in `package.json` that differs from the scaffold's, with how to see the new copies (`bun x brains-ops init <empty-dir>`, then diff). Nothing is overwritten. `initPilotRepo` returns the same report.
