---
"@rizom/brain": patch
---

`brain vault --json` publishes for an editor: `{"type":"publish","id":1,"path":"post/brewing.md"}` sends up what changed in the file, asks the brain to publish its entry, and answers `{"type":"published","id":1,"status":"published","url":"…"}`, or the brain's reason for not publishing. After a publish it syncs, so the file shows what the brain changed. Rizom Brain for Neovim uses it for `:Brain publish`.
