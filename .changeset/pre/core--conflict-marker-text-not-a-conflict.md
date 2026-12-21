---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

A note that shows a whole Git conflict example, such as a tutorial with `<<<<<<<`, `=======` and `>>>>>>>` lines, no longer stops every later Git commit, push and pull. Git's own record of unmerged files now decides what is in conflict. A merge the brain did not get to settle, for instance across a restart, is settled at the next commit the way a pull settles it: the brain's version is kept and the remote's text becomes a conflict in the Inbox, instead of being dropped or stopping the commit.
