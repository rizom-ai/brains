---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/plugins": patch
"@brains/social-media": patch
"@brains/blog": patch
"@brains/decks": patch
"@brains/seminar": patch
"@brains/document-plugin": patch
"@brains/ask-content": patch
"@brains/series": patch
"@brains/newsletter": patch
"@brains/playbooks": patch
"@brains/opportunity-agenda": patch
"@brains/site-content": patch
"@brains/web-chat": patch
"@brains/site-atlas": patch
---

A text that opens with a `---` block now shows whole wherever the brain publishes it or builds a prompt from it: a block of `key: value` lines between `---` rules, a horizontal rule with another one further down, a `---js` line, or two `---` lines with nothing between them. This covers blog posts, social posts and their AT Protocol records, decks, newsletters, seminar notes and the chair's reading of them, the Ask introduction in the chat and on the home page, the style guide's voice guidance, prompt overrides, playbooks, and the opportunity agenda's notes and suggestions. Before, such an opening was taken for the text's header: the page, record or prompt lost it, or the read failed, which emptied a deck, left a playbook out of the list or stopped a document from being attached to its card. A card whose text opens with a `documents:` block keeps its own attached documents when a new one replaces them.
