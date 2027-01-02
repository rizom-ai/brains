---
id: A28
theme: Shared team memory
title: Turn discussion into a record
canDo: Have the brain pick up tasks and decisions (and, if switched on, insights) from a team channel, with who said them, a notice in the channel (with Undo on Discord and Slack; in Matrix rooms the notice is plain text and a record is deleted in Studio), and later decisions marked as replacing earlier ones
feature: "`conversation-memory` channel pickup (`action-item`, `decision`, `insight`), optionally paused from Studio"
packages:
  - "@brains/conversation-memory"
bundles: [chat]
docs: [guides/team]
maturity:
  - part: tasks
    tag: Shipped
  - part: decisions, insights
    tag: Pilot
checkedAt: 0.2.0-alpha.1346 # Failed reading review: a channel whose reading failed is read again at the next try, seconds later; what is picked up is unchanged. Who added review: a decision recorded by hand names the member who recorded it; what is picked up from a channel, and who said it, are unchanged. Section pages review: Studio's section pages and titles changed; this capability works as before. One place per page review: Studio's menu puts every page in one place under seven sections; this capability works as before. Interrupted steps review: a notice that may have reached the channel is looked for there before it is posted again, and waits in the Inbox when the brain cannot tell; what is recorded and Undo are unchanged. Declared states review: a message to forget is forgotten after an ordinary pickup too; what is recorded, its notice and Undo are unchanged. Next steps review: picking up tasks from a conversation is unchanged. Tasks and menu review: the notice says Added to Tasks or Tasks updated; what is recorded is unchanged. Calendar page review: a card declares its due date for the Calendar; what a discussion leaves is unchanged. Library navigation does not change pickup or Undo. What a group's room records names the group in its file; undoing a pickup is unchanged. Project pickup writes the grouping with the record.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. A notice about one kind of record no longer repeats the kind on each line. Comment proposals review: with captureComments on, what a channel says about a passage of a linked entry is suggested as a comment for a person to accept (A60); what this capability offers is unchanged. Comment room review: a room about a restricted entry suggests comments too, and what such a room said is forgotten once read (A60); what this capability offers is unchanged. Comments page review: Studio's Comments page lists open threads and suggestions per person (A60); what this capability offers is unchanged. Derived-from-copy review: channel memory is now picked up without answers the brain made from another brain's shared copy, and what people say is picked up as before; what this capability offers is unchanged. Writes that only set a link, a flag or a status name no other brain; comments, lost edits and answers applied in Studio carry the brains they quote.
---
