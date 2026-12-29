---
"@brains/directory-sync": patch
"@brains/contracts": patch
"@brains/studio": patch
"@rizom/brain": patch
---

Move a brain to another private GitHub repository in Studio, also when `brain.yaml` names one. The new repository gets the content and its history first, and only then the brain leaves the former one, which stays as it is. Disconnecting goes back to the repository in `brain.yaml`. A personal brain's owner chooses freely; a team or an organization needs the operator's list in `ownerGit.repositories`. Set `ownerGit: false` to close this for a brain whose repository other systems write to.
