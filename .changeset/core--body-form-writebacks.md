---
"@brains/paperstage-intake": patch
---

A pasted paperstage whose outline opens with a `---` block keeps that block when it is edited and saved in the browser. Before, a save read the block as the outline's header: its first screen was dropped, and a `title:` or `stage:` line in it was taken as the paperstage's own.
