---
"@rizom/brain": patch
---

`brain vault --json` makes new entries' text for an editor: `{"type":"shapes","id":1}` answers the types an entry can be made of, and `{"type":"template","id":2,"entityType":"post","title":"…"}` answers that type's template with the title and today's date filled in, as Obsidian's templates are. Rizom Brain for Neovim uses them for `:Brain create`.
