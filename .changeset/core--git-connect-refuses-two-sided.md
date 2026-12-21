---
"@rizom/brain": patch
---

Connecting a Git repository that already has commits to a brain that already has content no longer replaces the brain's files and then deletes its entries. The connection is refused with nothing changed: the brain starts and runs on its own content without Git, and the startup log, `directory-sync_status`, Studio's Content sync and `/health/operate` say so. Connect an empty repository, or choose with `plugins.directory-sync.git.whenBothHaveContent`: `keep-brain` commits the brain's content over the repository's history and pushes it, `keep-repository` replaces the brain's content with the repository's as before.
