---
"@rizom/brain": patch
"@brains/chat": patch
---

Follow-up messages in Discord, Slack and Matrix can now wait in the five-message queue for up to thirty minutes instead of ninety seconds. If a chat platform is unreachable at startup, the brain retries with increasing delays and reports the connection problem in health checks.
