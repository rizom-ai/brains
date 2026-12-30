# Connect a Git repository in Studio

## Status

**In progress, approved.** The owner of a brain without a repository can connect an empty private GitHub repository in Studio.

- **Existing fleet brains keep their content repository.** Nothing here removes or replaces one.
- **New fleet brains start without one.** They get nightly off-server backups from their first installation.

Already built, as [the guide describes](../directory-sync-git.md#connect-a-private-github-repository-in-studio): local history without a remote, who can connect a repository, connecting without a restart, and the check of the approver before every transfer. A local brain has connected, synced, paused and disconnected a real private GitHub repository. What is left is a first installation of a new hosted brain as in §1.

## 1. New fleet brains

```text
user:add writes contentRepoOverride: false
  -> no repository is created, and brain.yaml has no git block
first installation
  no backup settings for this brain  -> stops before the server is claimed
  otherwise                          -> backup volume, deploy, nightly backup,
                                        one backup restored from its bucket
```

A user without the setting keeps today's behavior: a repository named after the handle. That is what existing users rely on. A brain with a Matrix homeserver cannot be backed up yet, so it still needs a repository.

## Delivery

1. Built: local history while `ownerGit` has no connection.
2. Built: connect, change, pause and disconnect without a restart.
3. Built: the check of the approver, and the free choice of a personal brain's owner.
4. Built: `user:add` and first installation for a brain without a repository. Switched off in the fleet until one new server has been installed this way.

Not included: GitHub App sign-in instead of a pasted token ([Git sync credentials](./git-sync-credentials.md), phase 3), hosts other than GitHub. A brain that has a repository can [move to another one](../directory-sync-git.md#move-to-another-repository).
