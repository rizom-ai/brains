---
"@brains/studio": patch
"@rizom/brain": patch
---

`brain vault` connects to a brain the way Obsidian does: with `--connect`, or on a terminal when no app password is kept, the brain opens in the browser on Account → Drive, and once you confirm there, Studio hands `brain vault` an app password of its own. It waits on this computer only (`127.0.0.1`, a free port), and the password goes over in a form post, never in an address. In Neovim, `:Brain connect` does it. Studio's Connect card now takes requests from Obsidian and from `brain vault`.
