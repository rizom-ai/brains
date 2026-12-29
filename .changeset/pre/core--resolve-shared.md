---
"@brains/contracts": patch
"@brains/agent-discovery": patch
"@brains/webdav": patch
"@brains/studio": patch
"@brains/vault-sync": patch
"@brains/obsidian-plugin": patch
"@brains/neovim-plugin": patch
"@rizom/brain": patch
---

Following a link to another brain's entry now opens what your brain can show you, not only a page.

- **A copy your brain holds opens from here.** When your brain keeps a shared copy of the entry a link names, following the link opens that copy without asking the other brain: in Studio, the copy's entry, read-only; in Obsidian and Neovim, its file at `@brain/type/id.md`. A copy whose owner stopped sharing it does not count, and the copy's own visibility decides who sees it.
- **An entry a trusted brain shares with yours opens as its text.** When a brain that trusts yours shares an entry with it and your brain keeps no copy, following a link to it shows the entry's text, read-only: in Neovim, in a buffer named `brain://@brain/type/id`; in Obsidian, in a window over your note; in Studio, in a new tab. Only people at trusted or above see it, as with shared copies. Nothing of it is kept.
- **Older editors keep working as before.** The drive's `.brain/resolve` gives copies and shared text only to an editor that asks for them with `readable=1`. An older Obsidian or Neovim plugin, or an older `brain vault`, gets the same answers as before: a page, or that there is none.
