---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/paperstage-intake": patch
---

**Everyone signs in once more after this upgrade.** That is everyone who uses Studio, the dashboard or chat, and every Paperstage visitor who signed in by email. Passkeys, accounts, connected AI apps, app passwords and notifications stay as they are.

The brain's sign-in cookies now carry the `__Host-` prefix, so a browser takes them only from the brain's own address: another site under the same parent domain can no longer plant a session in someone's browser. Cookies under the old names no longer sign anyone in, and the brain clears them when a browser still sends one. A brain on plain `http://localhost` keeps the unprefixed names.
