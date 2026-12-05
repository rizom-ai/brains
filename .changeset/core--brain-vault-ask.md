---
"@rizom/brain": patch
---

`brain vault --json` asks the brain for an editor: `{"type":"question","id":1,"question":"…","conversation?":"…","path?":"…"}` and `{"type":"approval","id":2,"conversation":"…","approval":"…","confirmed":true}` are answered by `{"type":"reply","id":…,"status":"ok","turn":{…}}`, or the reason it cannot be asked. Neither waits for a sync. Rizom Brain for Neovim uses them for `:Brain ask`.
