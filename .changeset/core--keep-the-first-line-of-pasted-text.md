---
"@brains/core": patch
---

Text you paste under a line like "Save this as a note. Keep my text." now always keeps its first line. The assistant sometimes started the saved text one line too late, so its first paragraph was missing without a word. That is now refused, and the assistant is told where your text starts. It also gets the start right more often on its first try.
