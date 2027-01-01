---
"@brains/studio": patch
"@rizom/brain": patch
---

Undo in the Studio editor no longer damages what someone else wrote. After another person's change came into your open entry, one Undo could take letters out of their sentences or put your old words into them, and a draft that saves as you type stored the result. Undo and Redo now pass over your edits to sentences that someone else has changed since, and go on to the edit before them. Edits elsewhere in the entry undo as before.
