---
"@rizom/ops": patch
---

A fleet user can have no content repository: set `contentRepoOverride: false`. The generated `brain.yaml` then names no Git remote, so the brain keeps its content's history on its own server, and no command creates, clones, seeds or archives a repository for that user. Setting it for a user who had a repository leaves that repository as it is.
