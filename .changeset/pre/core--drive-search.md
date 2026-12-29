---
"@rizom/brain": patch
---

Sync clients can search the brain. The drive answers `GET .brain/search?q=…&limit=…` with the entries found, by meaning where the brain keeps an index of it and by their words where it does not, each as its file, title, type, score and excerpt, as the person may see them. `brain vault --json` passes it on: `{"type":"search","id":1,"query":"…"}` is answered by `{"type":"found","id":1,"status":"ok","entries":[…]}`. Rizom Brain for Neovim uses it for `:Brain search` and `:Telescope rizom_brain search`.
