---
"@rizom/brain": patch
---

The person a personal brain belongs to can connect their own private GitHub repository in Studio, without a setting in `brain.yaml`. Everybody else sees who can. A brain of a team or an organization still needs a list of approved repositories from its operator (`plugins.directory-sync.ownerGit`), and an empty, malformed or missing list is never taken for a free choice. Brains with a repository in `plugins.directory-sync.git` are unchanged.
