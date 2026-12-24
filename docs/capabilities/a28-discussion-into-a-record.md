---
id: A28
theme: Shared team memory
title: Turn discussion into a record
canDo: Have the brain pick up action items and decisions (and, if switched on, insights) from a team channel, with who said them, a notice with Undo, and later decisions marked as replacing earlier ones
feature: "`conversation-memory` channel pickup (`action-item`, `decision`, `insight`), optionally paused from Studio"
packages:
  - "@brains/conversation-memory"
bundles: [chat]
docs: [guides/team]
maturity:
  - part: action items
    tag: Shipped
  - part: decisions, insights
    tag: Pilot
checkedAt: 0.2.0-alpha.1193 # Project pickup writes the grouping with the record.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. A notice about one kind of record no longer repeats the kind on each line.
---
