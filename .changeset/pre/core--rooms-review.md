---
"@brains/chat": patch
"@brains/contracts": patch
"@brains/matrix-server": patch
"@brains/studio": patch
"@rizom/brain": patch
---

Rooms connected to Discord and Slack hold up better. Removing a person's messages also removes what they changed them to, and one that was still waiting for the brain is not stored afterwards. A message that cannot cross no longer blocks the ones after it. Long messages arrive whole after an interruption, captions come along with files, nobody can change someone else's words in the channel, and reading Slack misses nothing that is said meanwhile. Studio says so when the bot may not read a Discord channel back. In rooms shared with another team, everyone chosen gets in, an invitation is taken back when the trust ends, labels cannot be faked, and an admin can always leave with the whole team.
