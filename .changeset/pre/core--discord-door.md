---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/conversation-service": patch
"@brains/matrix-server": patch
"@brains/plugins": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A Discord channel can lead into a room. In Studio, an admin opens **Who is here** in a room and chooses **Connect a channel**: from then on messages, replies, files, edits and deletions go both ways, everyone appears under their own name, and the brain answers once for both. The room says that the channel reads along. Only a channel marked as the team's can be connected, and it stops when that changes. What someone may ask of the brain stays what it is in that channel. An admin can remove what one person wrote on Discord from the room and from the brain's memory, and on disconnecting chooses to keep or delete what came from there. The bot needs Manage Webhooks and Read Message History in the channel.
