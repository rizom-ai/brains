---
"@rizom/brain": patch
"@brains/auth-service": patch
---

A new brain without mail logs its first passkey setup link at whatever address it runs, so the owner of a deployed brain can sign in. The line says until when the link works; a restart logs a new one. With mail configured the link is emailed and never logged. One-shot commands such as `brain tool` no longer replace the link the running brain logged.
