---
"@brains/utils": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/core": patch
"@brains/blog": patch
"@brains/link": patch
"@brains/portfolio": patch
"@brains/social-media": patch
"@brains/decks": patch
"@brains/note": patch
"@rizom/brain": patch
---

A note, post, link, project, deck or any other entry whose text opens with a horizontal rule (`---`) is now saved exactly as written. Before, the text between that rule and the next one was read as the entry's frontmatter: it disappeared from the body, turned into stray header fields, could change the entry's status or visibility, and a lone opening rule could make the save fail. The body is now stored whole under the entry's own header, which holds only the entry's own fields, and reads back unchanged. An entry that states no fields and opens with a rule is stored under an empty header (`---`, `{}`, `---`), so a file synced to disk gains those three lines. A leading block that holds prose, a list or a single value rather than fields, or that no second rule closes, is now read as body text instead of as a malformed header.
