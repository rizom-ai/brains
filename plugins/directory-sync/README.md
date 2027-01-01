# @brains/directory-sync

File-backed content synchronization for brain instances.

`directory-sync` maps files in a sync directory, usually `brain-data/`, to typed markdown entities keeps the directory's history in git, and can synchronize it with a git remote.

For a git-command-oriented explanation of the sync lifecycle and conflict policy, see [Directory Sync Git Overview](../../docs/directory-sync-git.md).

## What it does

- imports markdown files into the entity database
- exports entity changes back to files
- watches files and entity events for bidirectional auto-sync
- supports images under `image/`
- copies seed content on first run
- commits content changes to a local git history, without a remote or a token
- optionally pulls from and pushes to a content repository
- registers an optional Studio Sync workspace for operational status and manual sync
- can bootstrap a missing/empty local `file://` bare remote from seed content

## Path conventions

```text
brain-data/
  README.md                    # entityType: note, id: README
  post/my-first-post.md         # entityType: post, id: my-first-post
  site-content/home/hero.md     # entityType: site-content, id: home:hero
  image/cover.png               # entityType: image
```

Root markdown files become `note` entities. Exportable notes have exactly one ID segment and write `<id>.md` at the root; directories represent entity types. Directory-sync delegates stored-ID encoding and decoding to `@brains/entity-service` and owns filesystem placement. Every type-prefixed segment is retained: site-content ID `site-content:home:hero` exports to `site-content/site-content/home/hero.md`, separately from `home:hero` at `site-content/home/hero.md`.

The read-only `sync:path:request` message previews placement from an entity type, stored ID, metadata and serialized content. It returns a relative path, filename-leaf display offsets, the read-back identity (`owner`), a pure `writable` verdict, and `nameTooLong` when the refusal is about length. The latter three fields are optional for older responders. Previewing neither writes files nor creates folders; it does not look up existing entities or reserve destinations.

Before writes or deletion, a pure guard checks strict ID segments, flat-only notes, identity round-trip, and that no file or folder name is longer than the 255 bytes a disk takes. IDs made from a title are cut to 200 bytes, so only a typed or older ID can be too long. Historical invalid IDs raise `EntityPlacementError`; manual export reports failure and orphan cleanup keeps their database rows. Durable refusals are recorded as standing `placement` issues before acknowledgement. These issues clear when the entity exports or its delete intent is processed, not on unrelated successful exports.

A change waiting to be exported leaves the queue when its file is written or removed, or when it is refused: for its ID, a name too long, or a symbolic link in front of its file. One that fails for another reason stays in the queue and is retried, and an `export` issue names it until it succeeds. Neither holds up the other changes, and an entity has one of the two issues, whichever holds now.

Virtual-collection membership does not affect placement. A grouping field such
as `clients` is ordinary frontmatter: adding or removing a value never renames
an entity, moves a file, creates a directory, or changes export admission, and
an entity in several collections still has one stored identity and one export
destination. Export preserves unclaimed frontmatter keys, so membership
survives an export and reimport even when no grouping is currently declared.

No IDs are rewritten and no files are moved or migrated. Old-layout files require operator review; discovery and import interpretation are unchanged. The [golden inventory](test/entity-placement-golden.test.ts) records the seven changed path expectations. Its IDs are synthetic regression inputs, not an inventory of production notes.

## Typical brain.yaml config

```yaml
plugins:
  directory-sync:
    seedContent: true
    seedContentPath: ./seed-content
    initialSync: true
    autoSync: true
    git:
      repo: your-org/brain-data
      authToken: ${GIT_SYNC_TOKEN}
```

For a full git URL instead of `repo`:

```yaml
plugins:
  directory-sync:
    git:
      gitUrl: file:///tmp/mybrain-content.git
      branch: main
```

## Config reference

| Field                     | Default           | Notes                                                                                                              |
| ------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `syncPath`                | shell data dir    | Directory to sync, usually `brain-data/`                                                                           |
| `autoSync`                | `true`            | Watch files and export entity changes                                                                              |
| `watchInterval`           | `1000`            | File watcher polling interval in ms                                                                                |
| `includeMetadata`         | `true`            | Include frontmatter metadata                                                                                       |
| `entityTypes`             | unset             | Optional list of entity types to sync                                                                              |
| `initialSync`             | `true`            | Run startup import during shell coordination                                                                       |
| `syncBatchSize`           | `10`              | Batch size for sync jobs                                                                                           |
| `syncPriority`            | `3`               | Job priority, 1–10                                                                                                 |
| `seedContent`             | `true`            | Copy seed content when the target directory is effectively empty                                                   |
| `seedContentPath`         | cwd seed path     | Seed content directory                                                                                             |
| `deleteOnFileRemoval`     | `true`            | Delete entities when synced files are removed                                                                      |
| `syncInterval`            | `2`               | Periodic git pull/import interval in minutes                                                                       |
| `commitDebounce`          | `5000`            | Debounce before auto-commit after entity changes                                                                   |
| `git.repo`                | unset             | GitHub-style `owner/name` repo                                                                                     |
| `git.gitUrl`              | unset             | Full remote URL; overrides `repo`                                                                                  |
| `git.branch`              | `main`            | Branch to sync                                                                                                     |
| `git.authToken`           | unset             | Token for private remotes                                                                                          |
| `git.authorName`          | `Brain`           | Commit author name                                                                                                 |
| `git.authorEmail`         | `brain@localhost` | Commit author email                                                                                                |
| `git.bootstrapFromSeed`   | `true`            | Seed missing/empty local `file://` remotes from `seedContentPath`                                                  |
| `git.whenBothHaveContent` | `refuse`          | First connection, when the directory and the remote both hold content: `refuse`, `keep-brain` or `keep-repository` |

## Tools

The plugin declares one action and two reads, which the shell offers as tools, Admin only:

```bash
brain tool directory-sync_act '{"action":"sync","items":[{}]}'
brain tool directory-sync_status '{}'
brain tool directory-sync_history '{"entityType":"post","id":"my-first-post"}'
```

`directory-sync_act` action `sync` pulls from the git remote when one is configured, imports changed files, and lets auto-export/auto-commit handle entity changes; `full: true` rescans every file. `directory-sync_status` reports sync and git state. `directory-sync_history` reads git history for synced files; it is offered when the brain keeps [history](../../docs/directory-sync-git.md#local-history), with or without a remote.

Queued imports capture visibility-scoped entity revisions before enqueueing, across all file batches. The importer checks those original revisions again and uses atomic conditional writes; retries never refresh a queued precondition. An intervening edit, creation or deletion makes that file's import stale: it is skipped with a visible issue, without overwriting the newer entity, clearing its pending export, or quarantining the source. Direct imports capture their plan before processing files. These are per-file optimistic preconditions, not a global sync lock or a file/database merge policy.

Queued import and cleanup jobs preserve their durable projection-batch identity through the active-service facade; nested work still must match that identity. A live persist policy (such as a closed grouping vocabulary) can refuse otherwise valid Markdown. That import is reported as failed without moving the file into quarantine, so an explicit retry can succeed after the policy changes. Structural validation failures retain the existing quarantine behavior.

An import takes `visibility` and `groups` from the file, and keeps the stored value of either one the file leaves out. `groups` names the people groups a record is kept for, in a Markdown file's frontmatter or a document's `.meta.json`; an image file has neither field. A file that names groups on a public record is invalid, as one with an unknown visibility is: a Markdown file is quarantined, a document's import fails. See [keeping files for a group](../../docs/visibility.md#groups).

## Optional Studio workspace

When `@brains/studio` is installed, directory-sync registers an **Operations → Sync**
workspace at `/studio/workspaces/sync`. It shows directory, watcher, Git, automation, recent-run,
and quarantined-file status from a bounded runtime projection.

**Sync now** runs the same declared `sync` action as `directory-sync_act`. The workspace
is intentionally not a file browser or configuration editor. It exposes relative content
paths and a sanitized remote label; credentials and internal stack traces are never sent
to the browser.

A sync that failed stays on the page until one works, with the time since which none has. For the
repository, that is a pull that went through or an export that was pushed; a watched change that
imported is neither. What a load of the page finds wrong itself, a missing directory or an unreadable
checkout, is shown while it lasts and is not recorded. Once pulls have failed for half an hour, from
the first to the latest, the `git-progress` operational health check reports a `warning`: the brain
stays operational, so a deploy goes on.

Dashboard's existing read-only Sync card links to the workspace when Studio returns a
management URL. Without Studio, tools, messages, watcher, periodic sync, and Git automation
continue unchanged.

## Seed and local remote bootstrap

On startup, scaffolded instances configure `seedContentPath` to recipe-owned seed content. Seed files are copied only when the target data directory is effectively empty.

When `git.gitUrl` is a local `file://` remote, `git.bootstrapFromSeed` defaults to `true`. If the bare remote is missing or does not yet have the configured branch, directory-sync creates/seeds it from `seedContentPath`. Existing remote branches are left untouched.

Set `bootstrapFromSeed: false` to opt out.

## First connection to a remote with history

A directory that is not a checkout yet and holds no files is built from the remote. One that holds files is not: directory-sync refuses to connect, changes nothing, and the brain runs on its own content without Git. The refusal is logged at startup and reported by `directory-sync_status`, the Studio workspace and the `git-connection` operational health check. `git.whenBothHaveContent` makes the choice: `keep-brain` commits the directory's files over the remote's history and pushes them; `keep-repository` checks the remote out over the directory, deleting its files, after which the startup cleanup deletes their entities. See [Directory Sync Git Overview](../../docs/directory-sync-git.md#when-the-brain-and-the-repository-both-have-content).

A remote the first connection cannot reach is not treated as empty. The directory is initialized locally and the brain keeps working on its own content, not connected yet: `directory-sync_status` reports `git.connected: false` and each failed sync records the Git error. Every sync tries again, and the first one that reaches the remote applies the same rule and `git.whenBothHaveContent` before any merge. Once reached, the connection is established: going offline later and coming back is an ordinary sync. See [When the first connection cannot reach the repository](../../docs/directory-sync-git.md#when-the-first-connection-cannot-reach-the-repository).
