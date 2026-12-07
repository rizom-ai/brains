---
"@brains/plugins": patch
"@brains/core": patch
"@brains/app": patch
"@brains/auth-service": patch
"@brains/matrix-server": patch
"@brains/sdk": patch
"@rizom/brain": patch
---

The shell now encrypts the secrets a brain stores. It reads the deployment's key from `BRAIN_ENCRYPTION_KEY`, which replaces `ACCOUNT_SETTINGS_ENCRYPTION_KEY`; the old name is no longer read. For each purpose the shell derives a separate key, and it gives plugins a sealer for their purpose, never the key itself. Per-account plugin settings and the Matrix keys a brain holds now use these sealers. Matrix keys stored before this still open. A stored value that isn't sealed is refused. Account settings switch to the shared sealed format: none were stored in the fleet.
