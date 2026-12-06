---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A brain's Matrix bot reads and answers encrypted rooms. The brain sets up the bot's encryption once and keeps its recovery key. On each start the bot chats on a fresh device, which the brain signs with the bot's cross-signing key, so Matrix apps trust it. Devices from earlier starts are removed. Matrix apps reject a device whose keys change, and the bot's crypto lives in memory, so the bot never reuses an old device. The chat starts once the bot's encryption is ready, trying again in the background meanwhile. The brain's homeserver now allows 20 successful password sign-ins per account, then one every 20 seconds, because the brain signs its bot in several times as it starts; the limits on wrong passwords and per address are unchanged.
