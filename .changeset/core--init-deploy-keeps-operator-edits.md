---
"@rizom/brain": patch
"@rizom/ops": patch
---

`brain init --deploy`, `brains-ops init` and `brains-ops upgrade` no longer replace a deploy file you changed. Before, an added `env.secret` entry in `deploy.yml`, or an edit to a deploy script or workflow, was reverted without a word, and the next deploy ran without that secret. Now a file is upgraded in place only when it is exactly what an earlier version generated. `brain init --deploy` prints one line for each file it keeps; `--regen` replaces them.
