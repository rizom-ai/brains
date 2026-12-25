---
"@rizom/brain": patch
"@rizom/ops": patch
---

`brain init --deploy`, `brains-ops init` and `brains-ops upgrade` no longer replace a deploy file you changed. Before, an added `env.secret` entry in `deploy.yml`, or an edit to a deploy script or workflow, was reverted without a word, and the next deploy ran without that secret. Now a file is upgraded in place only when it is exactly what an earlier version generated. That now includes files that used to stay out of date: a standalone brain's workflows, Dockerfile and `extract-brain-config.rb`, and every pilot workflow and guide. `brain init --deploy` prints one line for each file it keeps; `--regen` replaces them.
