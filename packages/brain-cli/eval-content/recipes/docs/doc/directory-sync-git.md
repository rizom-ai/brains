---
title: "Directory Sync Git Overview"
section: "Run a brain"
order: 150
slug: "directory-sync-git"
description: "Connect a private GitHub repository, verify sync and resolve conflicts"
---

# Directory Sync Git Overview

Start with a private repository. Its readers can see files and history outside Studio’s access rules, including Restricted material. Git is not a [full backup](/guides/self-hosting#back-up-and-recover-a-local-brain).

[Keep history without a repository](#local-history) · [Connect a repository in Studio](#connect-a-private-github-repository-in-studio) · [Resolve conflicting edits](#conflict-resolution) · [Check why the site still shows old text](/docs/troubleshooting#old-site)

## Mental model

```text
Brain DB  <->  brain-data/ files  <->  git remote
            import/export             pull/commit/push
```

- **Export** means Brain entity → markdown/image file.
- **Import** means markdown/image file → Brain entity.
- **Git sync** means normal git operations around the sync directory, usually `brain-data/`.

The sync directory is the git working tree. The Brain database is another view of that same content.

## <a name="local-history"></a>History without a repository

A brain with no `git` setting keeps the history of its content on its own server. The content directory is a Git checkout there too, with commits and no remote. It needs no token and no network.

```text
entry saved, changed or deleted in the brain
  -> its file is written or removed, and the change is committed
file changed by hand in the directory
  -> committed by the next periodic sync, Sync now or commit
```

`directory-sync_history` reads the earlier versions of an entry. `directory-sync_status` reports `git.localHistory` with the branch and last commit, and **Sync** in Studio shows "Local history only" as the remote. A deleted entry leaves its file's earlier versions in the history, except for types whose [deleted files are purged](#purging-deleted-files-from-history).

This history lives on the same disk as the brain. It is not a [backup](/guides/self-hosting#back-up-and-recover-a-local-brain), but backups include it.

**Taking the `git` setting out** of a brain that had one: remove `plugins.directory-sync.git` from `brain.yaml` and restart. The brain commits what was not committed yet, and goes on with the same history on the same branch. It never contacts the former repository again. The checkout still names it as `origin`; nothing uses that.

**Adding a `git` setting** to a brain with local history is a first connection:

```text
the repository is empty
  -> it receives the whole local history
the repository holds the history this one came from
  -> the two are merged, and the local commits are pushed
the repository holds other content
  -> refused, unless whenBothHaveContent says which side to keep
files were purged from the local history since
  -> refused in the same way, because the repository still holds them
```

If `git.branch` is another branch than the local history is on, the history moves to that branch. When a branch of that name in the checkout holds other commits, the brain does not start and the error names both branches; nothing is changed.

**When no history is kept**, the brain runs on its files alone, as it does without a checkout:

- The content directory holds a Git repository the brain did not make, such as a vault you keep in Git yourself, or its checkout is on no branch. The brain leaves it alone. The reason is shown under **Sync**, in `directory-sync_status` (`git.noHistory`) and in the `directory-sync:git-connection` check of `/health/operate`.
- The content directory contains the brain's own directory (`syncPath: .`).
- The paths of the brain's directory and of the system's temporary directory are both too long for a Unix socket. Move the brain to a shorter path.

## Connect a private GitHub repository in Studio

A brain can be connected to a private GitHub repository from Studio, while it runs. One that has a repository already, also from `brain.yaml`, can be [moved to another](#move-to-another-repository). The operator sets a stable `BRAIN_ENCRYPTION_KEY`. Who can connect one depends on `brain.yaml` and on whom the brain belongs to; the first matching row counts:

| Configuration                                        | Who can connect in Studio                                 |
| ---------------------------------------------------- | --------------------------------------------------------- |
| `ownerGit: false`                                    | Nobody. For a repository that other systems write to too. |
| `ownerGit.repositories` lists repositories           | An active Admin, to a repository on the list              |
| Neither, and the brain belongs to a person           | That person, to any private repository they can write to  |
| Neither, and it belongs to a team or an organization | Nobody, until the operator approves a list                |

A list holds one to four exact GitHub.com repository names. An empty or malformed one is a configuration error, never a free choice.

```yaml
plugins:
  directory-sync:
    ownerGit:
      repositories: [example-team/brain-content]
```

1. Create a **private, empty** repository, without a README, license or first commit. Limit who can reach it: **everyone who can read the repository sees restricted content, earlier versions and deleted entries**, whatever their role in the brain. Everyone who can write to it can change or delete content in the brain.
2. Open **Settings → Connections → Add connection → GitHub**. Enter the repository's name as GitHub writes it, a branch such as `main`, how often to check for changes in minutes (1–1440), and a fine-grained token for this repository only, with Contents read and write. Confirm and choose **Connect GitHub**. The brain checks the repository and the token first, and saves nothing when that fails. The token is stored encrypted, never in the checkout or `brain.yaml`.

```text
the repository is private, empty, not a fork, not archived, and writable
  -> the connection is stored, and the brain sends its local history
  -> Studio shows "Connected" once the repository holds that history
one of these is not so
  -> nothing is stored; Studio says which
the push fails, or the brain stops during it
  -> Studio shows the reason; the brain goes on committing on its own
     server, and the next sync finishes the push
```

No restart is needed, also not to change the interval, replace the token, pause, resume or disconnect: each holds from the next transfer on, and a stop wins over a transfer that is still being prepared. One that is already running can finish.

**Pause** keeps the token and **Disconnect** forgets it. Both leave the files, their history and the repository as they are, and the brain goes on with local history. Revoke the token separately at GitHub. After a disconnect the same repository can be connected again, and gets what it missed.

The connection belongs to the Admin who saved or resumed it last. Before every fetch, push and purge the brain checks that this person may still connect the repository, and the saved connection, the address and branch in the checkout, and the repository on GitHub. It never forces a push of its content. When something is wrong, nothing is transferred and local commits go on:

| Studio shows              | Why                                                                                                                                                                                            | What to do                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Not connected yet         | The first sync is not finished                                                                                                                                                                 | Wait, or use **Sync now**                                       |
| Paused in Studio          | An admin paused it                                                                                                                                                                             | **Resume**                                                      |
| Paused, approval required | Whoever approved it is no longer an active Admin or no longer the brain's own person, the repository left the operator's list, or the connection is from before the brain kept who approved it | Someone who may connect it uses **Resume**                      |
| Paused, with a reason     | The saved connection can't be read, or the content directory belongs to another repository                                                                                                     | Ask the operator to check the encryption key or the directory   |
| Failed, with a reason     | GitHub can't be reached or refuses, or the repository is not the private one that was connected any more                                                                                       | Fix it at GitHub; the next sync tries again                     |
| Failed, another history   | The repository's branch was replaced with another history                                                                                                                                      | Put the earlier branch back on GitHub; nothing here was changed |

Giving somebody their role back, or putting a repository back on the list, does not resume a connection that needs approval. Every other Admin can always pause and disconnect it.

The same reason is in `directory-sync_status` (`git.notSyncing`) and under **Sync**. A saved connection that can't be used also degrades the `directory-sync:git-connection` check of `/health/operate`.

History the brain [kept without a repository](#local-history) goes to the connected repository. A checkout the brain did not make, or one that still names a former remote, is not connected. The broker notes in `.git/rizom-owner-git.json` which repository the checkout belongs to; where it sends content is decided by the encrypted setting alone, never by a file in the checkout. The [deletion](#purging-deleted-files-from-history) and merge rules below apply here too. Deleted files are not purged while a connected repository is paused or can't be reached, since it would bring them back. When they are purged after a disconnect, the brain lets go of the former repository, and can be connected to another empty one.

### Move to another repository

Choose **Move to another repository** in **Connections → GitHub**, or **Add connection → GitHub** when the brain's repository comes from `brain.yaml`. Enter an empty private repository and a token for it.

```text
the new repository passes the same checks as a first one
  -> the brain syncs once more with the current repository, in both directions
  -> it sends the branch with its history to the new one, and reads back that
     the new one holds exactly that commit
  -> only then it switches; Studio shows "Connected"
anything fails, or the brain stops, before that
  -> it goes on with the current repository; Studio shows why, and the next
     sync tries again
the new repository got content of its own meanwhile
  -> nothing is sent to it; choose another empty one
```

The former repository stays as it is, and the brain doesn't contact it any more. Only the brain's branch moves: issues, other branches and settings on GitHub stay behind. To stay after all, enter the current repository again before the move is done; its token is still there.

For a brain with a repository in `brain.yaml`:

- From the switch on, the one from Studio counts, also after a restart. **Pause** keeps changes on the server; it never goes back by itself.
- **Disconnect** goes back to the repository in `brain.yaml`, and sends what changed since. During a move it cancels the move.
- Once deleted files were [purged from the history](#purging-deleted-files-from-history) after the move, the repository in `brain.yaml` still holds them. The brain then refuses to go back, unless `whenBothHaveContent` says which side to keep.
- Taking `git` out of `brain.yaml`, or adding it, changes nothing while a repository from Studio is connected.

## Deployment-managed startup and repository setup

On startup, directory-sync ensures the sync directory exists:

```bash
mkdir -p brain-data
```

With a git remote configured and no checkout yet, directory-sync first asks the remote for its branches:

```bash
git ls-remote --heads <remote>
```

What happens next depends on which side already holds content:

```text
remote has no branches
  -> git init in the directory; its files stay and the first sync pushes them
ls-remote fails (network down, wrong token, repository not created yet)
  -> not connected yet: git init in the directory, its files stay;
     the first sync that reaches the repository decides as below
remote has branches, but not the one in git.branch
  -> refused: nothing is checked out or changed; the brain starts and runs
     without Git, and the refusal names the branches the remote has
remote has history, directory holds no files
  -> the remote is checked out in place
remote has history, directory holds files
  -> refused: nothing is checked out, cleaned or deleted;
     the brain starts and runs on its own content without Git
```

Any file in the directory counts as content, whatever its name, including seed content a first start copied in. Empty folders do not. A repository with a single README has history.

If the remote has history and the directory holds no files, the checkout is built in place rather than cloned, because a deployed data directory is a mount point that can be written into but not replaced:

```bash
cd brain-data
git init --initial-branch=main
git remote add origin <remote>
git fetch --no-tags origin main
git checkout -f -B main --track origin/main
git clean -fd
```

If the fetch fails, startup fails with it; the next start builds the checkout again, since an unfinished checkout is marked as such. A start that can't reach the repository finishes an unfinished checkout from what was already fetched; when nothing was, reaching the repository later counts as a first connection, so what the brain wrote meanwhile isn't replaced. When `ls-remote` fails or the remote has no branches, directory-sync initializes locally instead:

```bash
cd brain-data
git init --initial-branch=main
git remote add origin <remote>
```

Either way, the checkout is then configured:

```bash
git config user.name "Brain"            # git.authorName
git config user.email "brain@localhost" # git.authorEmail
git config pull.rebase false
```

The remote URL is stored without credentials; the token is supplied to each git command and never written to `.git/config`. It is sent to an `https://` address only, never to an `http://` one. Git hooks and automatic maintenance never run in the checkout.

### <a name="computer-git-settings"></a>Git settings of the computer

The brain's Git reads no settings of the computer or of whoever runs the brain: no `~/.gitconfig` or `$XDG_CONFIG_HOME/git/config`, no `/etc/gitconfig`, no personal ignore or attributes file. Signing, line endings and merging therefore work the same everywhere. A setting the repository needs goes in the checkout's own configuration, which the brain does follow:

```bash
git config --file brain-data/.git/config http.proxy http://proxy.example.org:3128
```

If you set one of these for your whole account or computer, set it there again:

| Setting                                                                                                    | You need it when                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `http.proxy`, `http.sslCAInfo`, `http.sslVerify`, `http.extraHeader` or another `http.*`, also per address | the repository is behind a proxy, has a certificate of your own or asks for a header                                                                                                                                                                     |
| `core.sshCommand`                                                                                          | you reach it over SSH with a key or option of its own                                                                                                                                                                                                    |
| `url.<address>.insteadOf`, `url.<address>.pushInsteadOf`                                                   | it is really at another address, such as a mirror                                                                                                                                                                                                        |
| `filter.lfs.*`                                                                                             | the repository keeps files in Git LFS. Run `git lfs install --local` and `git lfs pull` in the folder. The brain runs no Git hooks, so LFS storage lacks what it adds, and GitHub refuses the commit, until you run `git lfs push --all origin <branch>` |
| `commit.gpgSign`, `user.signingKey`, `gpg.*`                                                               | the repository refuses unsigned commits, and the key needs no password                                                                                                                                                                                   |

Environment variables are not settings of Git, and still count: `HTTPS_PROXY`, `GIT_SSL_CAINFO` and `GIT_SSH_COMMAND` of the brain's own process reach every transfer.

```text
the computer has an http.*, core.sshCommand, insteadOf or filter setting for this repository,
and the checkout does not
  -> **Sync** in Studio names the setting, never what it holds,
     and directory-sync_status lists it under git.settingsNotUsed
  -> set it in the checkout, and the next sync uses it and no longer names it
```

The content folder may belong to another account than the one that runs the brain, as a mounted folder often does. A repository on the same computer, with a `file://` address, is another matter: if it belongs to another account, Git serves it only when your own `safe.directory` names it: `git config --global --add safe.directory /path/to/repository.git`.

### When the repository lacks the branch

`git.branch` is `main` unless you set it, and older repositories often use `master`. A repository that has branches, but not the configured one, is not connected. The brain runs on its own content, and its changes are not in the repository. The refusal is logged at startup, shown under **Sync** in Studio, reported by `directory-sync_status` (`git.refused`) and degrades the `directory-sync:git-connection` check of `/health/operate`. Set `git.branch` to the branch that holds the content, or make the missing branch in the repository, then restart.

### When the brain and the repository both have content

A brain that ran without Git has files in its content directory and an entry for each. Given a repository that already has commits, directory-sync refuses to connect, because either side's content would have to give way. The refusal is logged as an error at startup, shown under **Sync** in Studio, reported by `directory-sync_status` (`git.refused`) and degrades the `directory-sync:git-connection` check of `/health/operate`. Every start refuses again until you choose one of three ways forward, then restart:

- **Connect an empty repository.** Nothing gives way: the brain's files are committed and pushed.
- **Keep the brain's content**, with `whenBothHaveContent: keep-brain`. The brain's files are committed on top of the repository's history and pushed, so the repository's branch then holds exactly the brain's files. What the repository held before stays in its history. The brain's files and entries are untouched.
- **Keep the repository's content**, with `whenBothHaveContent: keep-repository`. The repository is checked out over the directory: every file the brain had there is deleted, and the startup import then deletes each entry whose file is gone (with `deleteOnFileRemoval`, the default) and imports the repository's files. Make a [full backup](/guides/self-hosting#back-up-and-recover-a-local-brain) first.

```yaml
plugins:
  directory-sync:
    git:
      repo: your-org/brain-data
      authToken: ${GIT_SYNC_TOKEN}
      whenBothHaveContent: keep-brain
```

The setting is read only until the brain has connected: while the directory is not a checkout yet, while it holds local history only, or while the repository has never been reached. Remove it once the brain has connected.

### When the first connection cannot reach the repository

The network may be down, the token wrong, or the repository not created yet. directory-sync does not take an unreachable repository for an empty one. It initializes the directory locally and marks the checkout as not connected yet. The brain starts and keeps working on its own content, and commits it locally. `directory-sync_status` reports `git.connected: false` with the reason, **Sync** shows the state **Not connected yet**, and each failed sync records the Git error as an issue there.

Every sync tries the repository again: the periodic sync every `syncInterval`, **Sync now**, and each start. The first one that reaches it decides as a first connection, before anything is merged:

```text
repository has no branch
  -> the brain's history is pushed; connected
repository holds the brain's own history (a push already landed)
  -> connected; the sync merges as usual
repository has history, the brain holds no files
  -> the repository's files are taken; connected
repository has history, the brain holds files
  -> whenBothHaveContent: refuse (default)
       nothing is merged or pushed and the sync fails with the refusal;
       Git sync stays on, not connected to this repository: the refusal
       replaces "not connected yet" in git.notConnected and Sync,
       stands there and degrades directory-sync:git-connection until a
       sync or start connects; every later sync refuses again, and the
       next start runs without Git
  -> whenBothHaveContent: keep-brain
       the repository's history is merged in with the brain's files as the
       result (git merge -s ours) and pushed; both histories stay
  -> whenBothHaveContent: keep-repository
       the repository's branch is checked out over the directory; the sync
       deletes each entry whose file is gone and imports the repository's files
```

After the first contact, the connection is established. A repository that goes offline later, or a brain that restarts while it is unreachable, syncs again as before once the repository is back, and this decision is not made again.

A checkout set up by an earlier version while its repository was unreachable is not marked, and still merges as an established connection does (below).

If seed content is enabled and the sync directory is effectively empty, seed files are copied into the directory before import.

## Initial sync

Initial sync pulls remote content before importing files into the Brain database:

```bash
cd brain-data
git fetch origin main
git merge --no-edit refs/remotes/origin/main
```

Then directory-sync imports the resulting files:

```text
brain-data/ files -> Brain DB entities
```

If the remote branch does not exist yet, directory-sync bootstraps it:

```bash
git add -A
git commit -m "Bootstrap remote branch"
git push -u origin main
```

## Entity changes

When an entity is created or updated in the Brain app, directory-sync exports it to a file:

```text
Brain DB entity -> brain-data/<entity-type>/<id>.md
```

In git terms, the follow-up auto-commit is equivalent to:

```bash
git add -A
git commit -m "Auto-sync: <timestamp>"
git push -u origin main
```

When an entity is deleted, directory-sync deletes the matching file and the same auto-commit flow applies:

```bash
rm brain-data/<entity-type>/<id>.md
git add -A
git commit -m "Auto-sync: <timestamp>"
git push origin main
```

Auto-commit is debounced, so a burst of entity changes can be batched into one trailing commit.

## File changes

While `autoSync` is on (the default), directory-sync watches the sync directory live. It polls every `watchInterval` (1000 ms by default) and waits for a file to stop changing for two seconds before reading it, so a save in an editor is imported once, complete.

When a watched file changes on disk, directory-sync imports that file into the Brain database:

```text
brain-data/<path>.md -> Brain DB entity
```

That database update emits entity events, which can then export/write the final entity state back to disk. Git auto-commit then records the result:

```bash
git add -A
git commit -m "Auto-sync: <timestamp>"
git push origin main
```

If the entity also changed in the brain since the file and the entity last agreed, for example through a Studio save, the file's edit is not imported over it. It is kept as a conflict in the Inbox, and the file is rewritten with the brain's version.

When a watched file is removed and `deleteOnFileRemoval` is enabled (the default), directory-sync deletes the matching Brain entity. That deletion is then committed and pushed. An entity that changed in the brain since the file last matched it is not deleted; its file is written back instead.

### Renamed files

A renamed file is the same entity under another id. Comments and everything else kept for the entity move with it. So do its translations: the brain renames the files beside it, `form/feedback.nl.yaml` with `form/feedback.yaml`.

```text
a file is gone and a new one of the same type is there
  -> the new file holds exactly what the old one last held
       -> the entity is renamed
  -> the file was edited too, is empty, or its new id is already taken
       -> the old entity is deleted, with its comments and translations, and the new file is imported
  -> the brain changed the entity since its file last held it
       -> the entity stays and its file is written back; the new file is imported as another entity
```

The rule is the same for a Git pull and for the synced directory. To rename and edit a file without losing its comments and translations, sync the rename first and the edit after it. The watcher waits three seconds after a file is removed, so that a file that turns up under a new name is recognized as a rename. Links to the old name are not rewritten. With `deleteOnFileRemoval` off, the old entity stays and the renamed file is imported as a new one.

### Files that are not UTF-8

Markdown and YAML files must be UTF-8 text. Some older programs, mostly on Windows, save text in another encoding. The brain cannot read such a file as its author wrote it, so it leaves the file as it is.

```text
a Markdown or YAML file is not UTF-8, or holds a NUL character
  -> it is not imported, and an issue under **Sync** and in directory-sync_status names the file
  -> an entity whose file it is stays in the brain, and the file is not written over
       -> an issue names the file; once it is saved as UTF-8 it is imported
```

### <a name="ignored-files"></a>Files an ignore rule matches

The checkout follows the `.gitignore` in the repository, and the brain never changes that file. An entry whose file matches a rule is written to the folder, and is in no commit and in no copy of the repository.

```text
a rule in .gitignore matches the file of an entry
  -> **Sync** in Studio names it as left out of the repository,
     and directory-sync_status lists it under git.leftOutByGitignore
  -> change the rule, and the next commit takes the file along
```

### Symbolic links

Symbolic links in the sync directory are not followed, whether a pull brought them or someone made them there. The brain reads, writes, renames and deletes nothing through one, and the link itself stays as it is. The sync directory itself may be a link.

```text
a link is where a file or a type's folder would be
  -> nothing behind it is imported, and an issue under **Sync** and in directory-sync_status names the link
  -> an entity whose file is behind it stays in the brain, and its file is not written
       -> an issue names the link; once the link is gone, save the entity again
```

Put the file or folder itself in the place of the link. Removing a link deletes no entity.

## Manual sync

Directory sync gives the agent three tools, Admin only:

- `directory-sync_act`, action `sync`, queues a git pull and a scan of the sync directory; Studio's **Sync now** runs the same action;
- `directory-sync_status` reports the sync path, the last sync, whether the directory is watched, the last startup import and its issues, and the git state;
- `directory-sync_history` reads the git history of one entity, by `entityType` and `id`, optionally at a revision `sha`.

With git configured, a sync normally imports only the files changed since the last sync; `full: true` rescans every file, for files an earlier sync skipped:

```bash
brain tool directory-sync_act '{"action":"sync","items":[{"full":true}]}'
```

Running `sync` with git configured is roughly:

```bash
cd brain-data

# Preserve dirty local work first, if needed.
git add -A
git commit -m "Pre-pull commit: preserving local changes"

# Pull remote content.
git fetch origin main
git merge --no-edit refs/remotes/origin/main

# Push what the repository lacks: a merge, a file changed by hand.
git push origin main

# Import resulting files into the Brain DB.
```

When the push fails, what was pulled is still imported. The commits stay on this server, **Sync** says why, and the next sync pushes them.

Any entity changes caused by the import are later handled by the normal export and auto-commit path.

## Periodic sync

When `autoSync` and git sync are enabled, directory-sync periodically pulls remote changes:

```bash
git fetch origin main
git merge --no-edit refs/remotes/origin/main
git push origin main # only when the repository lacks a commit
```

If files changed, it queues imports through the job system. Resulting entity changes are committed and pushed by auto-commit. `syncInterval` sets the period in minutes (default 2).

## <a name="packing-history"></a>Packing the history

Git stores each commit as a few small files. At most once an hour, after a sync or commit, the brain counts them, and joins 1,000 or more into a pack with `git repack`. This changes no commit. Syncs and commits wait until it is done, usually a few seconds. The first time takes longer on a brain that has saved very often: 450,000 files took between half a minute and four minutes in a trial. A brain stopped halfway loses nothing, and packs again after its next start.

Git's own automatic maintenance stays off, because it can go on after the command that started it.

## Purging deleted files from history

A deleted entity's file leaves the checkout, but every earlier commit still holds it. An entity type whose records must really go when deleted declares `deletedHistory: "purged"` (Paperstage talks, their drawn pictures and claims do). Each periodic sync, after its pull, checks the folders of those types:

```text
files deleted under <type>/ that HEAD no longer holds
  -> none                                   : nothing happens
  -> none deleted historyPurgeDelay ago     : wait (24 hours by default)
  -> a merge is in progress                 : wait for the next sync
  -> origin/main has commits HEAD lacks     : wait; the next pull merges them
  -> otherwise: rewrite the branch without every one of those files
       git update-ref refs/heads/main <rewritten> <old>
       git push --force-with-lease=refs/heads/main:<origin/main> origin main
         -> refused (someone pushed since) : restore refs/heads/main, try next sync
       git reflog expire --expire=now --all
       git gc --prune=now
```

So the first deletion starts a 24-hour wait, and the purge then takes every file deleted so far: a day's deletions are one rewrite. Each rewritten commit keeps its author, committer, dates and message; a commit that held none of the files, and whose parents did not change, keeps its id. The rewrite uses Git's own plumbing (`read-tree`, `rm --cached`, `write-tree`, `hash-object`), so nothing beyond Git is needed. A file that exists again at HEAD keeps its history.

The reconciliation checkpoint is moved onto the rewritten commits. If it cannot be (it named a commit the rewrite does not map), the next sync is a full scan.

A rewrite makes every other clone diverge. Reset a clone to the remote rather than merging (`git fetch && git reset --hard origin/main`); a clone that merges and pushes the old commits back brings the files back into history, and the next purge takes them out again.

GitHub keeps commits that no branch reaches any more for a while: anyone with access to the repository who knows a removed commit's id can still open it, and GitHub does not say when it garbage-collects them. GitHub Support can be asked to remove them sooner.

Without a remote the same purge runs on the local history alone. References to a former remote go too, since they keep the purged files; that remote itself still holds them.

## Full rescans and newly enabled entity types

With git configured, a sync imports only what changed since its checkpoint, and the checkpoint records which entity types the last scan covered. When that set changes, for example after you enable a plugin that adds an entity type, the next sync rescans every file instead of only what changed since the checkpoint. Files under `brain-data/<new-type>/` that earlier syncs skipped are imported by that sync, usually the startup sync after the change, with no manual rescan.

The same full rescan follows a failed startup sync or import, and an import job that a worker refused because it does not know one of the job's entity types (during a rolling deploy, the previous container's worker may share the job queue). Such a job fails and retries on the current worker rather than completing with files skipped.

## Conflict resolution

Directory-sync does not do a semantic, entity-aware merge. It keeps track of the version each file and its entity last agreed on, and an edit made over an older version never silently replaces a newer one. The losing edit is kept as a conflict in the Inbox, where the person who made it or an Admin can apply it over the current version or dismiss it.

Edits arrive by four ways, and each can lose this way:

- **Studio**: a save over an entry that changed since it was opened is refused, and the edit is kept as a conflict;
- **the drive (WebDAV)**: a save from an older copy is answered as saved, and kept as a conflict instead of replacing the current version;
- **a file in `brain-data/`**: see [File changes](#file-changes);
- **a git pull**: see below.

An image that changed in both places is not kept as a conflict: the brain's newer image stays. See [Content Management](/docs/content-management#edit-conflicts) and [Drive and Obsidian](/docs/drive-and-obsidian) for the owner's view.

### Pull conflicts: the brain's version stays

Before pulling, dirty local work is preserved in a local commit:

```bash
git add -A
git commit -m "Pre-pull commit: preserving local changes"
```

Then the pull fetches and merges:

```bash
git fetch origin main
git merge --no-edit refs/remotes/origin/main
```

This means:

- changes to different files, or to different parts of one file, merge normally;
- when both the brain and the remote changed the same lines of an entry's file, Markdown or YAML, the brain's version stays and the remote's version is kept as a conflict in the Inbox, where it can be applied over the current version or dismissed;
- in the details file beside a document (`contract.pdf.meta.json`), each detail only one side changed is taken. One both changed, such as who may read the document, keeps the brain's value, and the sync issues name the file;
- a file the remote deleted while the brain changed it stays, and its entity is not deleted;
- a file the brain deleted while the remote changed it comes back;
- a binary file both sides changed takes the remote's version.

The remote's text of a conflicted file is held beside the checkout's git state until the conflict is recorded, so a restart between the merge and the recording does not lose it. The merge is committed as:

```bash
git commit -m "Auto-resolve merge conflict (the brain's version kept)"
```

A connected checkout whose history shares no commit with the remote has no version both sides started from. This happens when the repository's history was replaced, or when an empty repository received other commits before the brain's first push. There the remote wins:

```bash
git merge --no-edit --allow-unrelated-histories --strategy=recursive -Xtheirs refs/remotes/origin/main
```

After the merge, the final file state is imported into the Brain DB.

### Auto-commit conflicts: local wins

If a merge stopped before directory-sync settled it, for instance because the brain restarted in between, the next local auto-commit settles the files git left unmerged by the same rules as a pull: the brain's version stays, and the remote's text of the same lines is kept as a conflict in the Inbox. Then it commits:

```bash
git add -A
git commit -m "Auto-sync: <timestamp>"
```

Git's own index decides what is in conflict, never a file's text. A note that shows `<<<<<<<`, `=======` and `>>>>>>>` lines, such as a Git tutorial, commits like any other note.

## Short version

For normal operation, directory-sync behaves like a git bot around `brain-data/`:

```bash
git pull
# import/export Brain entities and files
git add -A
git commit -m "Auto-sync: <timestamp>"
git push
```

Its default conflict policy is:

- **the brain's version stays during pull**, and the remote's text of the same lines is kept as a conflict in the Inbox;
- **the brain's version stays during auto-commit cleanup**, by the same rules;
- **a file git left unmerged is never committed with conflict markers**.
