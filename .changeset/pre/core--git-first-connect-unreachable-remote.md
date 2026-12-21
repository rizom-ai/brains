---
"@rizom/brain": patch
---

A Git repository that cannot be reached when a brain first connects to it (network down, wrong token, repository not created yet) is no longer taken for an empty one. The brain keeps working on its own content and is not connected yet: `directory-sync_status` reports `git.connected: false`, each failed sync records why, and every sync tries again. The first sync that reaches the repository applies the same rule as a first connection, before anything is merged: if the repository and the brain both hold content, the connection is refused, or follows `plugins.directory-sync.git.whenBothHaveContent`. Before, that sync merged the two histories with the repository's version winning on every file both had. A connection that has been made once and then goes offline syncs as before when the repository comes back.
