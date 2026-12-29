---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/refined-note": patch
"@brains/newsletter": patch
"@brains/pamphlet": patch
"@brains/decks": patch
"@brains/paperstage": patch
"@brains/social-media": patch
"@brains/blog": patch
---

A generated refined note, newsletter issue, pamphlet, deck, paperstage, social post or blog post whose text opens with a `---` line (a block of `key: value` lines, a horizontal rule, a `---js` line or an empty `---` pair) keeps it as its text. Before, the block was cut, its keys could become the entry's fields (a `status:` line refused the save or set the status), a deck was refused for losing its first separator, and a refined note was placed in a grouping by a membership its text seemed to state.

Breaking for plugin authors: a generation's `EntityGenerationResult` states the form of its text. It returns `body` for text it or a model wrote, which the runtime frames with the result's `metadata` as its fields, or `document` for a whole document it built itself; `content` is gone. A result that states neither, or both, fails the generation with an error that says so.
