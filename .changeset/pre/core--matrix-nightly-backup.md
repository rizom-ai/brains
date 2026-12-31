---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/deploy-support": patch
"@brains/matrix-server": patch
---

The nightly backup now also covers a brain with its own Matrix homeserver: rooms, messages, the files people sent and its secrets go into the same recovery point, while everything keeps running. A homeserver put back from a backup signs every app out once, so that nobody misses new messages and no encryption key is used twice. `restore-homeserver.ts` does the same and then restarts the brain.
