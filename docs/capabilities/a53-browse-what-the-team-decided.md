---
id: A53
theme: Shared team memory
title: Browse what the team decided
canDo: List and search the decisions, insights and action items that still hold, and ask the brain about them
feature: "Studio Home → Memory (`conversation-memory`): sources and replacement history"
# Guide review: memory matches alone no longer trigger a follow-up after a save.
packages:
  - "@brains/studio"
  - "@brains/conversation-memory"
bundles: [web, chat]
docs: [docs/studio]
maturity: Pilot
checkedAt: 0.2.0-alpha.1159 # Read checks log no conversation data. Selection reviews create no memory. Private drafts are not team memories. Follow a word reads public records, not Studio Memory. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Brain sign-in review: Studio's Account → Security gains linked brains; this capability's surface is unchanged. Account sections review: plugins can add a section to Account, and the Matrix page moved there from Brain; this capability's surface is unchanged. Body form review: an entry read as its body is never read for a header, whatever it opens with; this capability's surface is unchanged. Memory excerpt review: excerpts and list items keep the text between two horizontal rules; this capability's surface is unchanged. Push refusal review: a notification subscription its push service keeps refusing is now dropped; this capability's surface is unchanged. Page refresh review: plugin pages that declare a refresh now keep refreshing, on the Account too; what this capability offers is unchanged. Linked brain removal review: a linked brain can be removed under Account → Security or by an admin, and brings the person's Matrix account there along; this capability's surface is unchanged. Place level review: a messaging connection can list the channels only the team can read, and a connection field may be left empty; what this capability offers is unchanged.
---
