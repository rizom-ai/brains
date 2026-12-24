---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/matrix-server": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A Slack channel can lead into a room, as a Discord channel can. An admin connects it in Studio under **Who is here**: from then on messages, replies, files, edits and deletions go both ways, and everyone appears under their own name. What is said in a Slack thread answers the message the thread is about, and an answer from the room goes into that thread. The brain's answers now go where the question was asked, on Discord too. A channel shared with another organization cannot be connected. The Slack app needs the bot scope `chat:write.customize`.
