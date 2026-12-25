---
"@rizom/brain": patch
"@rizom/brain-ui": patch
"@brains/site-professional": patch
"@brains/studio": patch
---

A new brain no longer starts with a public note about its own seed content. `brain init` explains `seed-content/` in the project's `README.md` instead. A brain that already has the note ("Personal Brain Seed Content", "Brain Seed Content", "Headless Brain Seed Content" or "Team seed content") keeps it; delete it like any other note.

The professional home page links an area of expertise only when the site has a topic page for it, and shows the others as text instead of dead links.

Saving an image's or document's details in Studio while someone else changes it is reported as a conflict instead of as saved.
