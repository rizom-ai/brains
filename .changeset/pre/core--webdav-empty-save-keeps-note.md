---
"@rizom/brain": patch
"@brains/webdav": patch
---

Saving an empty file over a note on the mounted drive no longer empties the note. Many programs empty a file before they write it, and one that stopped in between left the note without its text. The text that follows is saved as before.
