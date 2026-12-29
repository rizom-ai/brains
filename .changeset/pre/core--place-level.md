---
"@rizom/brain": patch
"@brains/chat": patch
"@brains/ai-service": patch
"@brains/mcp-service": patch
"@brains/content-service": patch
"@brains/entity-service": patch
"@brains/core": patch
"@brains/plugins": patch
"@brains/contracts": patch
"@brains/studio": patch
"@brains/faq": patch
---

In a Discord or Slack channel or a Matrix room, the brain now keeps to what everyone there may see, whoever asks. Restricted content no longer appears in any shared place, only in a direct message.

What teams will notice: in a channel that is not one of the brain's configured spaces, the brain uses public content only, for admins too. It no longer brings back earlier uploads there, and approvals for anything above the channel's level move to a direct message. Memory kept as restricted, the default outside the team bundle, is recalled in direct messages only. Playbook guidance for admins appears in direct messages only. In a Matrix room the level follows from the members: one person the brain does not know, even if only invited, makes the room public.

What an admin can set: **Studio → Brain → Connections → Team channel IDs** (or `teamChannels` on the Discord or Slack adapter) lists the channels only the team can read, where shared content may be used. Left empty, the configured spaces count as the team's. Keep direct messages on so people can ask there for what a channel may not show.
