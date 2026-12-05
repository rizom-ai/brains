---
"@rizom/brain": patch
---

`brain vault --json` answers what the brain relates to a file: an editor sends `{"type":"related","id":1,"path":"tea.md"}` and gets back `{"type":"related","id":1,"status":"ok","entries":[…]}`, or the reason it cannot tell. It is asked at once, not after a sync. Rizom Brain for Neovim uses it for its Telescope picker of related entries.
