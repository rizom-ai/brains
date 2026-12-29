---
"@brains/auth-service": patch
"@brains/matrix-server": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

A person can link a Matrix account from another server to their account on a brain, and unlink it. On the Matrix page in Studio they enter the account, and the brain's bot sends it a one-time link. Opening that link while signed in to the brain records the account as theirs, so messages from it count as theirs there. A link is valid for 30 minutes, once, and only for the person who asked for it. Unlinking leaves the person signed in. That uses a new `detachOwnIdentity` on the auth backend; `listUserIdentities` is now on the plugin contract too.
