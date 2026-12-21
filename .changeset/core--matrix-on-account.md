---
"@brains/plugins": patch
"@brains/studio": patch
"@brains/matrix-server": patch
"@rizom/brain": patch
---

Studio's Matrix page moved from Brain to the person's Account: your Matrix account, recovery key, devices waiting for approval and linked Matrix accounts are yours, so they now sit beside your profile and passkeys. A plugin workspace can now name the section `"account"`. Such a workspace is one section of the Account page, with its own `?section=` link, and is listed under no navigation area. Its old address opens the Account section, and the link a linked Matrix account opens returns there. Connected accounts still lists your Matrix ids and points to the Matrix section for linking them.
