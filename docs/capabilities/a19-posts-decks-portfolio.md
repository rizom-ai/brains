---
id: A19
theme: Publishing and external presence
title: Draft posts, decks, portfolio
canDo: Turn rough notes into a written post, a slide deck, a case study, or a pamphlet that fills exactly its pages
feature: "`publishing` bundle — `blog`, `decks`, `pamphlet`, `portfolio`, `series`; the default post page shows the supplied author"
packages:
  - "@brains/blog"
  - "@brains/decks"
  - "@brains/pamphlet"
  - "@brains/portfolio"
  - "@brains/series"
bundles: [publishing]
docs: [docs/content-management]
maturity: Production
checkedAt: 0.2.0-alpha.1339 # Series name review: a series named with an emoji alone gets its page like any other, and no longer stops the others; posts, decks and portfolio are unchanged. Portfolio project review: a pasted portfolio project is saved as a case study again, and asking for a project's printable PDF finds it. Entity faults review: a series renamed one post at a time keeps its description, cover, and visibility; drafting is unchanged. Portfolio templates, generation and attachments now register under case-study. Series review: descriptions read the style guide in the form its type's reads hold it; this capability's surface is unchanged. Generated body review: a generated post, deck or pamphlet whose text opens with a `---` block keeps that block as its text; this capability's surface is unchanged. Derived entries review: a series made private stays private with its text; drafting is unchanged.
---
