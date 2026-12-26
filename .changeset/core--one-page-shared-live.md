---
"@rizom/brain": patch
"@brains/studio": patch
"@brains/plugins": patch
"@brains/operator-view-react": patch
"@brains/action-board": patch
"@brains/action-items": patch
"@brains/opportunity-agenda": patch
"@brains/contracts": patch
"@brains/web-chat": patch
"@brains/chat": patch
---

A Board card and an opportunity each have one page in Studio, shared by you, others and the brain. A link or search result opens it there, beside the list it belongs to, and the page follows when someone else or the brain changes it. Edit its title and text where they stand; if someone changed the text meanwhile, Studio says so and keeps your words. Ask is one button for whatever is open, and the brain moves or rewrites a card or an opportunity itself when you ask. Selecting an opportunity in the agenda opens it instead of the editor, **Start triage** uses the same page, and **Close** brings the overview back. Plugin authors can make a workspace the page of an entity type with `opens`, edit text with an `in-place` form, and open an item beside a page of sections.
