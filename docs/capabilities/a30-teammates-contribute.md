---
id: A30
theme: Shared team memory
title: Let teammates contribute, safely
# New events created by teammates start restricted unless they choose another audience.
canDo: Allow trusted colleagues to add notes, links, refined notes, images, decisions, insights and tasks, with deleting, extracting and publishing still admin-only
feature: "`team` bundle trusted-collaborator entity permissions"
packages:
  - "@brains/note"
  - "@brains/link"
  - "@brains/refined-note"
  - "@brains/image-plugin"
  - "@brains/conversation-memory"
bundles: [team]
docs: [docs/brain-model]
maturity: Pilot
# Refine requires update on the notes and create on the result, not delete. Admin-only actions are unchanged.
checkedAt: 0.2.0-alpha.1346 # Failed reading review: only when a channel is read again after a failure changed; what teammates contribute is kept as before. Who added review: what a colleague adds keeps their name as who added it; what they may add is unchanged. Files of an entry review: a picture a colleague uploads while writing a note is read by the readers of that note; who can contribute what is unchanged. Writing review: an upload with the same filename does not replace a teammate’s image. Section pages review: Studio's section pages and titles changed; this capability works as before. Refine privacy review: Refine reads the chosen notes at the contributor's own access level, and leaves newer work alone. One place per page review: Studio's menu puts every page in one place under seven sections; this capability works as before. Interrupted steps review: what teammates may do is unchanged. Declared states review: a link that could not be captured says failed; what teammates may add is unchanged. Next steps review: contributing is unchanged; blocked tasks are counted once on Home. Tasks and menu review: what teammates may do is unchanged. Calendar page review: a card declares its due date for the Calendar; contributing is unchanged. No new write access from Timeline or Map. Group field review: a record names the groups it is kept for in its file; what this capability offers is unchanged. Joining a project room grants no extra record access.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. Generated note review: a generated body that opens with a `---` line stays the note's text; this capability's surface is unchanged. Generated refined note review: a refined note written from a body that opens with a `---` block keeps that block as its text; this capability's surface is unchanged. A notice about one kind of record no longer repeats the kind on each line. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged. Comment room review: a room about a restricted entry suggests comments too, and what such a room said is forgotten once read (A60); what this capability offers is unchanged. Comments page review: Studio's Comments page lists open threads and suggestions per person (A60); what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
