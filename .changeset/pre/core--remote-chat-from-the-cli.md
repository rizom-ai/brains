---
"@rizom/brain": patch
---

`brain --remote <url> chat "<message>"` sends the message to the remote brain and prints its reply, as the CLI reference says; it was refused before. Add `--conversationId` to continue a conversation. `chat` without a message and `--remote` explains that the interactive chat runs locally, and other refused built-in commands point to `help` on that brain instead of a command it may not offer.
