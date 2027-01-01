---
"@brains/studio": patch
"@rizom/brain": patch
---

Writing a new entry in Studio keeps the cursor in the field you are typing in. Before, in most types (a project, case study, milestone or event, among others) the cursor jumped to the first field that was still empty after the first letter: the title was stored as "Q", and the rest of it ended up in other fields. A save that is refused still takes you to the field to fix.
