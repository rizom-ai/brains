---
"@rizom/brain": patch
---

`brain vault --json` tells an editor the conflicts waiting for a choice, as it starts and whenever a sync makes or settles one, and settles one on the editor's word: `{"type":"settle","copy":…,"keep":"mine"|"brain"}`. The Neovim plugin shows a conflict as a diff with `:Brain conflicts` and settles it with `:Brain keep mine` or `:Brain keep brain`.
