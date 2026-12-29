---
"@rizom/brain": patch
"@brains/auth-service": patch
"@brains/conflict": patch
"@brains/contracts": patch
"@brains/conversation-memory": patch
"@brains/core": patch
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/studio": patch
"@brains/webdav": patch
---

A record kept for a group stays with it. Its file names the group in `groups`, beside `visibility`, so an edit outside Studio, a rename or a rebuild from the content repository no longer ends the group's access. An Admin places many records at once by writing `groups` in their files. A member cannot change it. Images keep their group through edits in the brain, but not through a rebuild from files, which cannot name one.
