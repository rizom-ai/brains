---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

The brain's Matrix notifications, invitations and link messages are now encrypted in encrypted rooms. They used to arrive there as plain text, and Element marked them with a red warning. A message that cannot be encrypted is not sent: it is tried again while the bot's encryption is starting, and otherwise fails with a code that says why. Chats the brain opens to deliver a message are encrypted too when it holds the bot's keys. On a first deploy, where the homeserver starts after the brain, the bot now gets its encryption without a restart.
