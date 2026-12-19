---
"@brains/chat": patch
---

A secret Matrix delivery, such as a passkey setup link, now opens and records a fresh private direct room when the recorded one no longer qualifies, for example after the person left it or someone else was invited. It still sends only to a room whose audience verifies as the bot and that person, and new direct rooms set invite-only joins and private history explicitly.
