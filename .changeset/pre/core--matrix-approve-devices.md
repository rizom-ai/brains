---
"@brains/matrix-server": patch
"@rizom/brain": patch
---

A person can approve their new Matrix devices in their brain. When a Matrix app asks to confirm their identity and they choose "Use another device", the brain's device on their account answers. The Matrix page in Studio then shows the new device with the emoji to compare, and "They match" verifies it. "They don't match" refuses it, and a request left unanswered for five minutes is cancelled.
