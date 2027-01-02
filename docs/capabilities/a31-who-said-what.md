---
id: A31
theme: Shared team memory
title: Keep who-said-what
canDo: Keep a record of which person contributed each item
feature: Actor / source metadata on messages; decisions and insights record who made them; every record keeps who added it and who last changed it, shown to members in Studio
packages:
  - "@brains/conversation-service"
  - "@brains/conversation-memory"
bundles: [chat]
docs: []
maturity: Pilot
note: records who spoke; linking one person across channels is unverified
# The account receipt identifies the original reviewer; each public response is attributed by its reviewed domain.
# Checking saved attachment references does not change messages or attribution.
checkedAt: 0.2.0-alpha.1346 # Failed reading review: only when a channel is read again after a failure changed; who said what is recorded as before. Who added review: every record now keeps who added it, whatever its type, and Studio shows it to members; a decision or insight recorded by hand says "Recorded by" with the member's name on the Memory page. Records made before this name nobody. Section pages review: Studio's section pages and titles changed; this capability works as before. One place per page review: Studio's menu puts every page in one place under seven sections; this capability works as before. Interrupted steps review: attribution is unchanged. Declared states review: attribution is unchanged. Next steps review: attribution is unchanged. Tasks and menu review: who said what is recorded and shown as before. Calendar page review: a card declares its due date for the Calendar; attribution is unchanged. Library retains Memory attribution and sources. Group field review: a record names the groups it is kept for in its file; what this capability offers is unchanged. Project pickup preserves source attribution.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. Connected channels review: what someone writes in a Discord channel that is connected to a room is kept under their own name, and is gone from the conversation and its search once an admin removes it; the rest is unchanged. A notice about one kind of record no longer repeats the kind on each line. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged. Comment room review: a room about a restricted entry suggests comments too, and what such a room said is forgotten once read (A60); what this capability offers is unchanged. Comments page review: Studio's Comments page lists open threads and suggestions per person (A60); what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote. Conversation ids review: a conversation stays with the place it began in, so what is said in a channel is never added to a chat; who said what is recorded as before.
---
