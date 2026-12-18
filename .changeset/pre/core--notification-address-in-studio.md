---
"@brains/notifications": patch
"@rizom/brain": patch
---

An admin sets where the brain's notifications go in Studio, under Brain → Notifications: an email address, or a Matrix user when the brain has Matrix. The address set there wins over `notifications.defaultRecipient` until it is removed, and is kept in runtime state, so a restart keeps it. The page also sends a test alert and says when no address is set or nothing can deliver to it. The agent reaches the same page through its workspace tools.
