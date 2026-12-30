# Move a brain to another Git repository in Studio

## Status

**In progress.** Built, released in 0.2.0-alpha.1296 and tried on a hosted brain. What is left is closing it for `docs`. The owner of a brain that already has a repository can move it to an empty private GitHub repository of their own, in Studio. This holds for a repository named in `brain.yaml` and for one [connected in Studio](../directory-sync-git.md#connect-a-private-github-repository-in-studio).

- **A brain moves only when its owner asks for it.** Nothing here moves, removes or replaces a repository by itself.
- **The former repository is never deleted, rewritten or forced.** Until the switch it is synced as before; after it, the brain does not contact it.

## 1. Who can move a brain

The rules for connecting one, applied on the server and again before every transfer:

| Configuration                                | Who can move it in Studio                                 |
| -------------------------------------------- | --------------------------------------------------------- |
| `ownerGit: false`                            | Nobody. For a repository other systems write to.          |
| `ownerGit.repositories`                      | An active Admin, to a repository on the list              |
| No `ownerGit`, and the brain has a person    | That person, to any private repository they can write to  |
| No `ownerGit`, and a team or an organization | Nobody. Studio says that the operator can approve a list. |

`ownerGit: false` also closes the connection for a brain without a repository. The `docs` brain gets it once it runs a version that knows the setting, since the release writes to its repository.

## 2. The move

```text
owner enters repository, branch and a fine-grained token, then confirms
  -> the repository is private, empty, not a fork, not archived, and writable
  -> the wish to move is stored sealed, with the account that made it
  -> a last sync with the current repository, in both directions
  -> the brain's branch, with its history, is pushed to the new repository
  -> the brain reads back that the new repository holds exactly that commit
  -> only then: the switch, in one step on disk
  -> Studio shows "Connected" to the new repository
anything fails, or the brain stops, before the switch
  -> the brain goes on syncing with the current repository; Studio shows the
     reason, and the next sync tries the move again until the owner cancels it
the current repository can't be reached
  -> no switch: changes in it could be missed; Studio says so
the new repository got content of its own meanwhile
  -> refused; nothing is forced
the approver may not connect it any more
  -> no transfer to it; the current repository goes on
```

Only the brain's own branch moves. Issues, other branches and settings on GitHub stay behind, and Studio says so.

## 3. After the switch

- The repository the checkout belongs to is written in the checkout, in one step. From then on it counts, not the one in `brain.yaml`: also at a start, which never contacts the former repository. Pause, a new token and the approver check work as for any connection.
- **Paused or not allowed** means local history only. It never falls back to the former repository by itself: that would send content somewhere the owner left.
- **Disconnect** forgets the connection. A brain with a repository in `brain.yaml` goes back to that one, and sends what changed since; Studio says so before. Without one it keeps local history, as today. During a move, disconnecting cancels it.
- When deleted entries were purged from the history after the move, the former repository still holds them. Going back would bring them back, so the brain keeps local history instead, and Studio says why.
- An operator who later takes the repository out of `brain.yaml` changes nothing for a brain that moved.
- The former connection's token is kept, sealed, only until the switch.

## 4. What the fleet needs first

| Part                        | After a move                                                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Backup before a deploy      | Asks `origin` with the fleet's token, which can't read the owner's repository, so the deploy stops. Fixed: the backup no longer asks it. |
| Content sync of a deploy    | Only adds a missing profile to the former repository. No change.                                                                         |
| Retiring a brain            | Archives the former repository. The owner's own is theirs and is not touched.                                                            |
| An older version of a brain | Goes on with the repository in `brain.yaml`, and sends it what changed since. Nothing is lost.                                           |

## Delivery

1. Built, and in use in the fleet: the backup before a deploy records the checkout of a brain connected in Studio without asking its remote.
2. Built: `ownerGit: false`. Left: the fleet's generated `brain.yaml` can carry it, and `docs` has it.
3. Built: the move, and disconnecting after it, tested on real Git repositories with the brain stopped after every Git call.
4. Done: a hosted test brain moved to a throwaway GitHub repository and back. All 330 commits arrived, the former repository stayed as it was, an update with its backup worked while it was moved, and disconnecting brought back what changed since.
