---
"@rizom/ops": patch
---

A repo scaffolded by `brains-ops init` now installs. Its `package.json` declared `@brains/utils` as `workspace:*`, a package that exists only inside the brains monorepo, so `bun install` failed in every new repo and with it every scaffolded workflow. The scaffold no longer declares it; nothing in the repo used it. An existing repo that still has the line keeps it: remove `"@brains/utils": "workspace:*"` from its `package.json`.
