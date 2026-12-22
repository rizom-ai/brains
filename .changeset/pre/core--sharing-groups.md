---
"@rizom/brain": patch
"@brains/admin": patch
"@brains/auth-service": patch
"@brains/contracts": patch
"@brains/plugins": patch
"@brains/studio": patch
---

Admins can share a record with a group of people at once. Create a group such as Board under **Administration → Groups** and add its members, then choose the group in a record's **Share** dialog, which lists who is in it. Membership is live: someone added to the group later reads everything already shared with it, and someone removed from it stops reading those records. Current members are sent the same private notice as individual readers.
