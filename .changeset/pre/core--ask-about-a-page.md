---
"@brains/studio": patch
"@brains/plugins": patch
"@brains/contracts": patch
"@brains/web-chat": patch
"@brains/action-items": patch
"@brains/sdk": patch
"@brains/action-board": patch
"@brains/calendar": patch
"@brains/opportunity-agenda": patch
"@rizom/brain": patch
---

Ask the brain about a whole page. On the Board, Opportunities and Calendar, **Ask** with nothing open is about everything the page shows, at the filters you chose: "What is stuck here?" It can change several items at once, and one approval names each item and what happens to it. Moving cards and giving them an owner or a date is now one change. Lists in the brain's answers no longer lose their marks at the edge of the panel, an approval you gave is no longer offered again there, and a page opened from a link with a plain colon in its address follows your clicks.

A plugin's page can take part with `ask: workspaceAskOf(read, (query) => input)` on its Studio workspace.
