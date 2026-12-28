---
"@rizom/brain": patch
"@brains/chat": patch
---

When several people write to the brain in one Discord, Slack or Matrix thread while it is busy there, each of them now gets an answer, in the order they wrote and each with their own permissions. Until now only the last person was answered. Their messages keep the ⏳ until it is their turn. Several messages in a row from one person are still answered together.
