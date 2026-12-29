# Connect a Git repository in Studio

## Status

**Approved, in progress.** A brain without a repository keeps local history. Its owner can connect an empty private GitHub repository in Studio, without a restart.

- **Existing fleet brains keep their content repository.** Nothing here removes or replaces one.
- **New fleet brains start without one.** They get nightly off-server backups from their first installation.

Already built: [local history without a remote](../directory-sync-git.md#local-history), and the [Studio connection](../directory-sync-git.md#connect-a-private-github-repository-in-studio) to a repository from an approved list, which applies after a restart.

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

```text
brain starts, no repository connected
  -> the broker owns the checkout and commits every change locally
  -> Studio shows "Local history only", and "Connect" to whoever §1 allows
content directory holds a checkout the brain did not make
  -> left alone, no history; Studio says why
```

This includes a brain with `ownerGit` and no connection, which keeps no history today.

## 3. Connect without a restart

```text
owner enters repository, branch and a fine-grained token, then confirms
  -> repository is private, empty, not a fork, not archived, and writable
  -> connection is stored sealed, with the account that made it
  -> the running broker attaches the checkout and pushes the local history
  -> Studio shows "Connected" only after the remote holds the pushed commit
verification fails, or the repository is not empty
  -> nothing is stored; the brain keeps its local history
the push fails or the brain stops during it
  -> Studio shows the reason; local commits go on; the next sync finishes it
the remote has moved to another history
  -> refused; nothing is forced
```

The confirmation says that readers of the repository can see restricted content, and earlier versions and deleted entries in the history. Changing the interval, rotating the token, pausing and disconnecting need no restart either. Disconnecting keeps both copies and returns the brain to local history. A connected brain cannot switch to another repository.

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

1. Local history while `ownerGit` has no connection.
2. Connect, change, pause and disconnect without a restart.
3. The approver check in §4, then the owner's free choice in §1. The free choice does not ship without the check.
4. `user:add` and first installation for a brain without a repository.

Then connect a throwaway private repository to a real brain, from Studio, before calling this done.

Not included: GitHub App sign-in instead of a pasted token ([Git sync credentials](./git-sync-credentials.md), phase 3), hosts other than GitHub, switching repositories.
