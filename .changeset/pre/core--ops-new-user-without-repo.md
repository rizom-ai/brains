---
"@rizom/ops": patch
---

`user:add` starts a new user without a content repository (`contentRepoOverride: false`) and reminds the operator to set up its off-server backup. Existing users keep their repository. To give a new user a repository named after the handle, remove that line before the first deploy.
