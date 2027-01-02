---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

When a Git pull meets a change the brain made to the same lines, the brain's version now stays for every kind of entry. Before, that held for Markdown files only. A form, a language version, a reference or a Studio grouping that was edited on both sides took the repository's text, and the edit made in the brain was gone without a word. The repository's text is now kept as a conflict in the Inbox, as it already was for notes and posts.

A document's details are merged one by one. If you make a PDF private while a colleague corrects its file name in the repository, the PDF is private and has the new name; before, it was shared again. When both sides change the same detail, the brain's stays and **Settings → Sync** names the file.

A conflicting file whose header is broken no longer stops every later sync. Its text goes to the Inbox, for Admins only.
