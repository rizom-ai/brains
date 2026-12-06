---
"@brains/studio": patch
"@rizom/brain": patch
---

A form's points per answer can be filled in in any spreadsheet app. In Studio's form editor, Questions offers "Download points": a CSV with a row per answer and a column per type, each keyed, holding today's points. "Bring in points" reads a filled-in sheet back and lists every change beside the current value; nothing changes until "Apply". Applying puts the changes in the unsaved form, so Try it shows their effect before the form is saved. A sheet that doesn't fit the form, such as one with a missing answer, an unknown type or a cell that is no number, is refused whole, naming each problem. Sheets saved with semicolons or tabs are read too.
