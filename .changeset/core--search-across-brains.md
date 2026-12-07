---
"@brains/contracts": patch
"@brains/plugins": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@brains/webdav": patch
"@brains/vault-sync": patch
"@brains/neovim-plugin": patch
"@rizom/brain": patch
---

Search the brains yours is connected with, from your editor.

- In Neovim, `:Brain search! tea ceremonies` searches your brain and every brain it is connected with. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Tea Ceremonies`); Enter on one opens its page in the browser, or says it has none. `:Telescope rizom_brain search across=true` picks from the same.
- A brain that does not answer within five seconds is named as not answering, and one past its limits as busy; your brain leaves a busy one alone until it takes searches again.
- Only the words you typed leave your brain, never your notes. No AI model runs on either side.
- Any brain may search yours: it finds your public, published entries, and your shared ones too when your brain trusts it, each as its title, the passage that matched and its page, never its text.
- Your brain sets what being searched costs it: at most 60 searches an hour from any one brain (`a2a.searchesPerCallerPerHour`), and each counts against the daily allowance of public questions (`a2a.publicAsks`). Past either, a search is answered as busy.
- `brain vault --json` takes `brains` on a `search` line (`all`, or a comma list of domains) and answers with what each brain found.
