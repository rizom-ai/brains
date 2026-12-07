---
"@brains/studio": patch
"@rizom/brain": patch
---

A form's tables can be filled in from a file in the owner's own layout. Each table in Studio's form editor now offers "Read your own file": the brain reads a spreadsheet saved as CSV, or a text or Markdown file, and proposes the changes it finds for that table, in the language the editor is showing.

The review lists each change beside the current value, with a box to leave it out, and lists under "Not placed" anything the brain found but could not match to a row and column. Nothing changes until "Apply". Every review of a sheet brought back now has the same boxes.
