---
"@rizom/brain": patch
"@brains/studio": patch
"@brains/plugins": patch
"@brains/operator-view-react": patch
"@brains/calendar": patch
"@brains/contracts": patch
"@brains/web-chat": patch
---

Tell Ask what to change in an open note, post or any other entry, and the brain changes the text itself, with **Undo**. It works on what you have not saved yet, and leaves the text alone when you changed it meanwhile. Ideas still wait for **Apply**, now replace only the passage they are about, and can be undone too. An event has one page as well: it opens beside the calendar, is edited or cancelled there, and follows when someone else or the brain changes it; the brain changes its title, notes, place, link and repeating directly instead of asking for approval. The Calendar page no longer fails in a month with events on more than 30 days. For plugin authors, a workspace that `opens` an entity type now refreshes when an entry of that type changes, and a month block takes the `chosen` day. In `calendar_list`, each time an event happens is told apart by `occurrence` instead of `id`; `event` is the id a change names.
