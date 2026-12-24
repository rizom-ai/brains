---
id: A31
theme: Shared team memory
title: Keep who-said-what
canDo: Keep a record of which person contributed each item
feature: Actor / source metadata on messages; decisions and insights record who made them
packages:
  - "@brains/conversation-service"
  - "@brains/conversation-memory"
bundles: [chat]
docs: []
maturity: Pilot
note: records who spoke; linking one person across channels is unverified
checkedAt: 0.2.0-alpha.1193 # Project pickup preserves source attribution.  Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. Connected channels review: what someone writes in a Discord channel that is connected to a room is kept under their own name, and is gone from the conversation and its search once an admin removes it; the rest is unchanged. A notice about one kind of record no longer repeats the kind on each line.
---
