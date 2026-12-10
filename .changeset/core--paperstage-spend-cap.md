---
"@rizom/brain": patch
---

Paperstage's paid calls (drawing, writing an outline, answering on stage) now have a daily spend cap, $5 a day unless the owner sets `plugins.paperstage-intake.spend.dailyCapUsd`; once it is spent, they are refused until the next UTC day. Answer limits are now remembered across restarts and shared by every process, as drawing and writing already were.
