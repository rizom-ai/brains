---
"@brains/contracts": patch
"@brains/chat": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

People no longer have to look up a brain's Matrix bot by its id. The brain opens each person's direct chat with it, so the chat is there when they first sign in to a Matrix app. The chat is private and encrypted, opened once per person, and doesn't return after someone leaves it. People who already have a chat with the bot keep that one, and a chat the bot invited them to is accepted for them and encrypted. A chat that cannot be opened is tried again while the brain runs.
