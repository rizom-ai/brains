---
"@brains/paperstage-intake": patch
"@rizom/brain": patch
---

Paperstage's editor now opens in Write with the stage directions hidden. A visitor who shows them is remembered in this browser, and the editor opens with them shown on the next visit.

Hidden directions stay whole while the words around them change. Deleting or pasting over a stretch that runs across one keeps it on its own lines. A quoted line typed right after a note no longer joins the note, and an empty line typed right after a hidden direction stays in sight. A `<!--` that hasn't been closed yet no longer hides the words between it and the next direction.
