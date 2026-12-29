---
"@brains/contracts": minor
"@rizom/brain": minor
---

Feeds carry each body as the site renders it: HTML, with links to entries resolved to their pages, images rendered, and every address absolute, instead of the Markdown source, which feed readers showed as `## ` headings and `[[…]]`. The site build hands extensions a `renderMarkdown` beside `generateEntityUrl`.
