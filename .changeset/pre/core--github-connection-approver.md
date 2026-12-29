---
"@rizom/brain": patch
---

A GitHub repository connected in Studio now belongs to the Admin who approved it. Before every transfer the brain checks that this person is still an active Admin and that the operator still approves the repository. When not, nothing is transferred and Studio shows "Paused, approval required", until an Admin approves the connection again with **Resume**. Restoring a role or the list does not resume it by itself. A connection made before this change names no approver, so it is paused once in the same way. Brains with a repository in `plugins.directory-sync.git` are unchanged.
