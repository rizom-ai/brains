---
"@rizom/brain": patch
"@brains/conversation-memory": patch
---

A channel is read again right after the model fails. The brain reads a chat channel for action items, decisions and insights. When the model did not answer once, for example because of a rate limit, the tries that followed took the channel for one already being read and did nothing. What people said could then stay unread for up to a day. The next try, a few seconds later, now reads it.
