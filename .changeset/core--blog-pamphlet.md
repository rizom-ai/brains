---
"@brains/blog": patch
"@brains/media-page-composer": patch
"@brains/media-renderer": patch
"@rizom/brain": patch
---

Posts can now be rendered as folded A5 pamphlets (attachment type `pamphlet`), with a cover, dark-railed text pages and a colophon on the back. The page lays itself out before printing. It splits paragraphs and lists at page ends, keeps headings with their text, keeps quotes whole, and picks the largest type that fills a multiple of four pages. When no type size fits, the render is refused with the number of words to cut or add, and the brain edits the post and renders it again.
