---
"@brains/chat": patch
"@rizom/brain": patch
---

On Discord, Slack and Matrix, a message sent while the brain is still answering is now marked with ⏳ until the brain picks it up. A message that is left out, because more than five were waiting, it waited over 30 minutes or the brain restarted, now gets a reply: "I didn't get to this one. Send it again if it still matters." Before, it was dropped without a word. Slack apps need the `reactions:write` scope and Discord bots the Add Reactions permission for the mark; the reply works without them.

During a deploy, the old and the new container no longer both answer a Discord or Matrix message: the new one does. In a followed thread where the brain needs a mention, a mention that waited behind a message without one is now answered.
