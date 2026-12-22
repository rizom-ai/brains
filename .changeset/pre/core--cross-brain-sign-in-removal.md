---
"@brains/contracts": patch
"@brains/auth-service": patch
"@brains/admin": patch
"@brains/matrix-server": patch
"@brains/studio": patch
"@rizom/brain": patch
---

A person can remove a brain they sign in through, under Account → Security, and an admin can on the People page. Removing it ends the person's sessions, Claude connections and app passwords. A person keeps at least one passkey or linked brain, so the last passkey can now go while a linked brain remains.

Linking a brain, or signing in through one already linked, also links the person's Matrix account on that brain and invites it to the rooms they share with the bot. Only an account on that brain's own homeserver is accepted. It goes when the brain is removed, unless the person also linked it by hand. The one-time link stays for Matrix accounts that are not on a linked brain.

`brain auth reset-passkeys` now removes linked brains too.
