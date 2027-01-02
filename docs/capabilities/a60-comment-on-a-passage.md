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
note: Whoever can read an entry can comment on it; comments are never public. An edit made outside Studio that adds words inside a commented passage can leave the thread on the part before them. Studio's Comments page lists the open threads and counts what is new to each person; no push notification or email is sent for a comment. The brain reads an entry's comments and comments, replies and resolves for the person who asks, under their name. Suggestions from conversations are off unless a brain turns on captureComments; they come from the room about an entry and from channels the brain picks up when someone links to the entry there, and show in Studio, the Obsidian plugin and Neovim.
# Comments opens the thread. Drafts survive panel close and retries reuse a submission identity.
checkedAt: 0.2.0-alpha.1346 # Failed reading review: a room about an entry is read again right after a failed try; comments work as before. Who added review: records keep who added them; comments keep their own authors as before. Stopping review: an open page no longer holds up a brain that stops; this capability works as before. Writing review: the phone sheet can close to choose replacement words and reopen for explicit attachment. Section pages review: Studio's section pages and titles changed; this capability works as before. One place per page review: Comments stays a page of Home; comments are unchanged. Interrupted steps review: comments and their suggestions are unchanged. Overlapping writes review: a suggestion accepted as somebody dismisses it stays a thread; comments are otherwise unchanged. Declared states review: comments and suggestions are unchanged. Next steps review: comments and suggestions are unchanged. Tasks and menu review: Comments is under Home; what is new is still counted beside its name. Calendar page review: comments are unchanged. Comments moves to Library with anchors and suggestion review intact. Group field review: a record names the groups it is kept for in its file; what this capability offers is unchanged. Comment room review: a room about a restricted entry suggests comments too, and what such a room said is forgotten once read (A60); what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
