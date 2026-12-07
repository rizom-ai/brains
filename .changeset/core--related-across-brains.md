---
"@brains/contracts": patch
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/neovim-plugin": patch
"@brains/obsidian-plugin": patch
"@rizom/brain": patch
---

Related can show what the brains yours is connected with hold near the note you are in, when you turn it on.

- It is off by default, and nothing leaves your brain while it is off. Turn it on per editor: **Related across connected brains** in Obsidian's plugin settings, `related = { other_brains = true }` in Neovim's setup.
- When it is on, the related panel or pane lists their entries under "Other brains", below your own brain's, each marked with its brain. A click in Obsidian, or Enter in Neovim, opens one as a link to it opens.
- Your brain asks them with the note's title and opening, at most 500 characters in all, never the whole note. It asks only after you have stayed on a note for two seconds, and once until you save the note. A brain that is busy or does not answer is named there, and not asked again for now.
- The drive's `.brain/related` takes `&brains=all`, or a comma list of domains, as `.brain/search` does, and answers with `others`, `notAnswering` and `busy`; `brain vault --json` passes `brains` on in a `related` line.
