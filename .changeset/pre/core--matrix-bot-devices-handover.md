---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A deploy no longer leaves a brain's Matrix bot chatting without encryption. During a deploy the previous process still runs for a moment, and its routine removal of old bot devices also removed the new start's devices. That cut off the new start's encryption setup with a 401. A new start now records its chat device in shared state before it creates any device. An older process that sees a newer device recorded stops tending the bot's devices and removes nothing.
