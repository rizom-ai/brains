---
"@rizom/brain": patch
"@brains/app": patch
"@brains/conflict": patch
"@brains/core": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/studio": patch
"@brains/templates": patch
"@brains/webdav": patch
---

The actions a brain grants a people group under `permissions.groupActions` now apply to its members in Studio, through the brain's own tools and on the drive, and a member can move a group's entry to Shared in Studio. Making an entry public now takes the right to publish its type: a Trusted person without it saves new entries as shared, and is told to ask an Admin.
