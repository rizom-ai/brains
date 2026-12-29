---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

The Matrix recovery keys and device tokens a brain holds are now stored encrypted. The key comes from `ACCOUNT_SETTINGS_ENCRYPTION_KEY`, derived for this use only. Keys stored earlier are encrypted the next time the brain starts. A brain without that secret no longer holds any Matrix keys: its bot chats without encryption, and people set up their keys in their own Matrix app.
