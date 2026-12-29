# Connect a Git repository in Studio

## Status

**Approved, in progress.** The owner of a brain without a repository can connect an empty private GitHub repository in Studio.

- **Existing fleet brains keep their content repository.** Nothing here removes or replaces one.
- **New fleet brains start without one.** They get nightly off-server backups from their first installation.

Already built: [local history without a remote](../directory-sync-git.md#local-history), and the [Studio connection](../directory-sync-git.md#connect-a-private-github-repository-in-studio) to a repository from an approved list, without a restart (§2 and §3). Any active Admin can make that connection, and the brain does not yet check who approved it.

## 1. Who can connect a repository

Apply the first matching row, on the server.

| Configuration                             | Who can connect in Studio                                              |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `git.repo` or `git.gitUrl`                | Nobody. Studio shows the repository as managed by the deployment.      |
| `ownerGit.repositories`                   | An active Admin, to an exact repository on the list.                   |
| Neither, and the anchor is a person       | That person, to any private repository they can write to. No new flag. |
| Neither, and a team or organization brain | Nobody. Studio says that the operator can approve a list.              |

An empty or malformed list is a configuration error, not unrestricted access.

## 2. Before anything is connected

Built: the brain commits every change locally and Studio shows "Local history only". Still to do: "Connect" is offered to whoever §1 allows, and Studio tells everybody else why not.

## 3. Connect without a restart

Built, as [the guide describes](../directory-sync-git.md#connect-a-private-github-repository-in-studio). Still to do: the connection is stored with the account that made it.

## 4. A transfer checks who approved it

Before every fetch, push and purge the broker checks that the account that made the connection still passes §1.

```text
approver is still allowed          -> transfer
demoted, suspended, removed,
no longer the anchor, or the
repository left the list           -> no transfer; local commits go on;
                                      Studio shows "Paused, approval required"
someone allowed approves again     -> transfers resume
standing cannot be read right now  -> no transfer now; tried again next time
```

Restoring a role does not resume a paused connection: someone allowed under §1 has to approve it again. A connection saved before this change names no approver and is paused in the same way.

A person who can edit synced files cannot change where they are sent: the connection is read only from sealed runtime state, never from the checkout.

## 5. New fleet brains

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

One pull request each, tests first. Real disposable Git repositories, fake GitHub API.

1. Built: local history while `ownerGit` has no connection.
2. Built: connect, change, pause and disconnect without a restart.
3. The approver check in §4, then the owner's free choice in §1. The free choice does not ship without the check.
4. `user:add` and first installation for a brain without a repository.

Then connect a throwaway private repository to a real brain, from Studio, before calling this done.

Not included: GitHub App sign-in instead of a pasted token ([Git sync credentials](./git-sync-credentials.md), phase 3), hosts other than GitHub, switching repositories.
