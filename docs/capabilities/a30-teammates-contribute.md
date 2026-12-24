---
id: A30
theme: Shared team memory
title: Let teammates contribute, safely
canDo: Allow trusted colleagues to add notes, links, refined notes, images, decisions, insights and action items, with deleting, extracting and publishing still admin-only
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
checkedAt: 0.2.0-alpha.1193 # Joining a project room grants no extra record access.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. Generated note review: a generated body that opens with a `---` line stays the note's text; this capability's surface is unchanged. Generated refined note review: a refined note written from a body that opens with a `---` block keeps that block as its text; this capability's surface is unchanged. A notice about one kind of record no longer repeats the kind on each line.
---
