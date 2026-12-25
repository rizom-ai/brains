---
id: A60
theme: Shared team memory
title: Comment on a passage
canDo: Select words in an entry and discuss them in a thread beside it, with replies and resolving, from Studio, Obsidian or Neovim; a thread stays with its words while the entry is edited; what people say about a passage in its room or a channel can be suggested as a comment
feature: "`comment` (web bundle): threads of comments on a passage of an entry, kept as entities and found again by their words"
packages:
  - "@brains/comments"
  - "@brains/conversation-memory"
bundles: [web, chat]
docs: [docs/studio]
maturity:
  - part: Studio
    tag: Shipped
  - part: Obsidian and Neovim
    tag: Pilot
  - part: Suggested from conversations
    tag: Pilot
note: Whoever can read an entry can comment on it; comments are never public. An edit made outside Studio that adds words inside a commented passage can leave the thread on the part before them. Nobody is notified of a comment or a reply yet. Suggestions from conversations are off unless a brain turns on captureComments; they come from the room about an entry and from channels the brain picks up when someone links to the entry there, and show in Studio only.
checkedAt: 0.2.0-alpha.1215 # Group field review: a record names the groups it is kept for in its file; what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged.
---
