---
"@rizom/brain": patch
---

`brain vault <folder> --json` talks to an editor in JSON lines: what it plans, reports and asks goes out on standard output, and answers, saved files, files held unsaved, `sync` and `stop` come in on standard input. A file the editor says it saved goes up at once, and a file it holds unsaved is left alone. The Rizom Brain plugin for Neovim, in `packages/neovim-plugin`, runs it.
