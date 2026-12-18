---
"@brains/auth-service": patch
"@rizom/brain": patch
---

`brain restore` invalidates old sessions, setup links, Drive app passwords and OAuth tokens before publishing the restored directory. Sign in again after reviewing access, reconnect OAuth clients and create new Drive passwords. Passkeys, accounts and the A2A peer identity are preserved. The original brain and its encrypted backup are not changed.
