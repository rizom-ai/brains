---
"@brains/chat": patch
"@rizom/brain": patch
---

When a brain's Matrix bot chats with encryption, the adapter no longer stores its session. The bot gets a fresh device on every start and never reuses a session, so the stored copy only left a live access token in the brain's state. A session stored earlier is removed. A bot chatting without encryption still stores its session, which it reuses across starts.
