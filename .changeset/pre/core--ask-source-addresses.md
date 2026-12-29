---
"@brains/contracts": patch
"@brains/a2a": patch
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/neovim-plugin": patch
"@brains/obsidian-plugin": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A source your brain's answer drew from another brain now opens as a link to that brain's entry does.

- When your brain asks a brain it is connected with, each source that brain cites carries its address, `@yeehaa.io/post/scale`, made from that brain's domain and the entry's type and id.
- In Neovim's Ask pane such a source shows its address. Enter opens it as `gf` opens a link to it: its page in the browser, or why it cannot open. `i` on it inserts `[[@yeehaa.io/post/scale|Its Title]]` at the cursor in the note beside the pane.
- In Obsidian's Ask panel a click on such a source opens it the same way, and **Insert link** puts that link at the cursor in your note.
- In Studio's chat a source with a page still opens that page. One without a page opens through its address, in a new tab.
- The drive's Ask answer gives such a source as `address` beside its `url`, never as a file of yours; `brain vault --json` passes it on.
