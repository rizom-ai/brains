---
"@brains/contracts": patch
"@brains/agent-discovery": patch
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/neovim-plugin": patch
"@brains/obsidian-plugin": patch
"@brains/studio": patch
"@rizom/brain": patch
---

Link to an entry of a brain yours is connected with, from your editor: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

- In Neovim, type `[[@` and completion offers the brains yours is connected with. Pick one and type a few words: completion offers that brain's entries, and picking one writes the link with its title. `gf` on such a link opens the entry's page in the browser, or says that its brain does not answer or shows no such entry.
- In Obsidian, the same after `[[@`. Clicking such a link opens the entry's page in the browser, where Obsidian would otherwise make a new file of it.
- In Studio's editor, a ⌘-click on such a link opens the entry's page in a new tab.
- The page comes from what your brain last heard of a link you saved, or from asking that brain now. Only the words you type are sent to it.
- The drive answers `.brain/brains` with the brains you may link to and `.brain/resolve?address=@brain/type/id` with an entry's title and page; `brain vault --json` passes both on as `brains` and `resolve` lines.
