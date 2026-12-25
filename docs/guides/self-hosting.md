---
title: Running your own brain
slug: self-hosting
order: 50
section: Run a brain
persona: Running your own brain
for: You want the brain on your own machine or server, your content in a folder and a git repository you control, and the site on your own domain.
summary: Your own server, content and domain
material:
  - from: A folder of Markdown
    where: An Obsidian vault, a notes folder
    becomes: note
    how: Copy its Markdown files to the top of brain-data/
  - from: Saved links
    where: Bookmarks you keep as Markdown files
    becomes: link
    how: Put them in brain-data/link/ with the link fields at the top
  - from: Pictures
    where: Images your notes refer to
    becomes: image
    how: Put them in brain-data/image/
---

## Choose a recipe

A recipe chooses the features you start with. Pick one before you install:

- **personal** for notes and chat without a public website.
- **professional** to publish writing or a portfolio on your own site.
- **team** for a shared workspace with documents and a board.
- **headless** to run without the web interface or Studio.

The choices are written to `brain.yaml`, where you can add or remove features later. When you add one, the files already in `brain-data/` for its type are imported the next time the Brain starts.

Exact steps: [brain.yaml reference](../../packages/brain-cli/docs/brain-yaml-reference.md).

## Install and start

Follow [the local setup instructions](../../packages/brain-cli/docs/getting-started.md#prerequisites). You’ll need Bun 1.5 or later and an OpenAI API key for the default setup. Use your chosen recipe in the `brain init` command. For example, for a team, run `brain init my-brain --recipe team` instead of the personal version.

For a Brain with Studio, register your passkey using the one-time setup link in the terminal. If you’re setting up a shared workspace, [invite your team](./team.md#invite-your-people) once they can reach the Brain at its own address.

Exact steps: [Getting started](../../packages/brain-cli/docs/getting-started.md#prerequisites), [CLI reference](../../packages/brain-cli/docs/cli-reference.md).

## Bring a folder

**Choose an audience before copying files.** A note without `visibility` defaults to `public`, even without a website. Public callers can read it through enabled interfaces. For an admin-only note, add `visibility: restricted` to its existing YAML header, or start the file like this:

```markdown
---
visibility: restricted
---

# Client notes
```

Keep a copy of the originals. Try one file first and check its visibility in Studio → Library → Notes. See [visibility levels](../content-management.md#visibility).

Your content lives in `brain-data/`. A Markdown file at the top becomes a note. One placed directly in `note/` is moved to the top. Every folder is read as an entity type: one named after a type, such as `brain-data/link/`, holds files of that type, each with the fields the type needs at the top, and images go in `brain-data/image/`. Other top-level folders are skipped. Keep the structure of a notes folder by putting it under `note/`: `brain-data/note/projects/client.md` appears in the Projects folder in Notes. A file that does not match its type is renamed with `.invalid` and left for you to fix.

The brain keeps the folder and itself in step while it runs: add or edit a file and the brain updates; change something in chat or Studio and the file changes.

To open a hosted brain's files on your computer, mount its drive: in Studio under **Account → Apps & devices → Drive**, create an app password, allowing saving changes if you want to edit, and follow the steps for macOS Finder, Windows, GNOME Files or rclone.

To work in Obsidian, [create a separate empty vault](./obsidian.md#start-with-a-new-vault) before enabling the plugin. Don't connect your private archive to try it out.

Exact steps: [Content management](../content-management.md), [The Drive and Obsidian](../drive-and-obsidian.md).

## Keep it in git

**Use a private repository.** Anyone who can read it may see Restricted material and earlier revisions, regardless of their Studio role. Review repository access before the first push. Git history is not a complete backup.

For an existing Brain, check [Git setup options](../directory-sync-git.md) first: connect an empty repository, since the brain refuses to connect one that already has commits until you [choose which content to keep](../directory-sync-git.md#when-the-brain-and-the-repository-both-have-content). For a new Brain, create it with `--content-repo owner/name`, which sets the repository under `directory-sync` in `brain.yaml`, and put a token that can push to it in `.env` as `GIT_SYNC_TOKEN`. The brain clones the repository, pulls on a schedule, and commits and pushes its own changes, so the repository keeps a history of the files it receives.

Exact steps: [Directory sync and git](../directory-sync-git.md).

## Back up and recover a local brain

**Saved** means the brain accepted the edit. File sync runs separately. Check **Brain → Content sync** for problems and verify recent edits, especially visibility changes, in the files. A copy of `brain-data/` alone is not a backup of the running brain.

1. Stop the brain normally and wait for both web and worker processes to exit. Resolve export errors before relying on the Markdown copy.
2. Copy the stopped instance to protected storage, including `data/` (databases and passkeys), `brain-data/`, `brain.yaml`, package manifest, `bun.lock`, local source and any custom storage paths. Secure secrets separately. Keep the backup out of Git.
3. To rehearse recovery, restore to a **new** directory with the original instance stopped. Restore the matching secrets and storage, isolate external integrations, run `bun install --frozen-lockfile` and `bunx brain start`, then check sign-in, recent notes and visibility before reconnecting. Keep the original until the checks pass.

### Rehearse an encrypted local restore

For a standard, stopped local instance with auth enabled, [the offline CLI](../../packages/brain-cli/docs/cli-reference.md#brain-backup) can capture the five durable databases and local files together. No Git remote is needed. This is a recovery drill, not scheduled or off-server protection. Keep using the full procedure above for custom storage, replicas, Matrix or other state outside the listed paths.

1. Stop the brain, Git broker, external writers and automatic restarts. Create a private store outside the instance. Keep the original `BRAIN_ENCRYPTION_KEY` and an independent `BRAIN_BACKUP_KEY` (32 random bytes encoded as unpadded base64url) in a password manager, separate from the store. Supply both through the operator process environment only. Do not put the backup key in the instance or pass it on the command line.
2. From the instance directory, run `brain backup --stopped --domain example.org --store /private/points` with the domain from `brain.yaml`. Leave out `--domain`, here and in the later steps, if `brain.yaml` has none; the `BRAIN_ENCRYPTION_KEY` fingerprint then identifies the brain. If the brain crashed, the backup refuses its leftover lease; when you are sure no brain runs on the data, add `--ignore-stale-heartbeat`. Uploaded files in `data/upload/` are not captured, not even the input of an unfinished job; the command prints how many it left out. If you ever ran `brain assets:migrate`, first [move its record](../../packages/brain-cli/docs/cli-reference.md#backup-migration-record) out of `data/`, or the backup refuses. If the instance directory is its own btrfs subvolume, you can skip step 1's stop and use `--live` instead of `--stopped`; [the reference](../../packages/brain-cli/docs/cli-reference.md#brain-backup) lists what it needs. Record the snapshot ID and exact CLI version separately. Copy the entire snapshot directory to protected storage.
3. On an isolated machine with the matching CLI, both keys and the copied store, run `brain restore <snapshot-id> --domain example.org --store /private/points --to /private/rehearsal`. The destination must not exist. A failed check leaves it unpublished. The command does not start the app.
4. Unset the backup key. The restored copy keeps accounts and passkeys but rejects old sessions, setup links, Drive passwords and OAuth tokens. Check for passkeys, accounts and grants revoked since capture. After review, people must sign in again, reconnect OAuth clients and issue new Drive passwords as needed.
5. Leave the rehearsal on **recovery hold**. The CLI blocks startup, workers, tools and Git. Inspect the configuration, content and databases offline; `brain assets verify` still works. Keep the network isolated and automatic restarts disabled. Compare pending jobs with provider receipts, including deliveries made after capture. Run [`brain recovery exports`](../../packages/brain-cli/docs/cli-reference.md#brain-recovery-exports) from the restored directory. Check pending writes and deletions against the files, staged edits and local Git history. Preserve conflicting edits separately. If exports are pending, repeat the review after reconciliation and add its `--reviewed-exports <fingerprint>` to the approval command. Apply later revocations and deletions. Restored queued publications and unfinished invitations stay suspended individually after startup approval. Check provider records before retrying a publication or resending an invitation, even if it says **Failed**. Keep the whole brain on hold if any other work could repeat or access is uncertain.
6. For an actual replacement only, isolate the old host and restore deployment secrets separately. After reconciliation, run [`brain recovery approve <snapshot-id> --domain example.org --reconciled`](../../packages/brain-cli/docs/cli-reference.md#brain-recovery-approve) from the restored directory with the matching CLI. This permits startup but starts nothing. Keep external access controlled during cutover; never run two live copies. Use the pinned dependencies and the original embedding model to rebuild semantic search.

For a deployed brain, use the [nightly backups](../../packages/brain-cli/docs/deployment-guide.md#nightly-backup) and [restore procedure](../../packages/brain-cli/docs/deployment-guide.md#restore-deployed-brain) of the deployment guide instead.

## Put it online

The deployment path uses a GitHub repository, a Cloudflare zone and a Hetzner server. Review the prerequisites, cost and backup plan before provisioning anything.

- **New instance:** supply the intended domain with `brain init my-brain --deploy --domain your.domain` (replace the example name and domain).
- **Existing local instance:** back it up first. Inside its directory, `brain init . --deploy` adds deployment files but preserves the existing `brain.yaml`. **Passing a new domain does not replace the old one.** Review the generated changes and set `domain:` in `brain.yaml` explicitly.

Check the actual domain and deployment target before preparing certificates, pushing secrets or deploying. A code deployment does not transfer your local database or passkeys.

Exact steps: [Deployment guide](../../packages/brain-cli/docs/deployment-guide.md).

## Upgrade a local brain

1. In the instance directory, record `bunx brain --version` and the installed configuration. Choose an exact target release and read its migration notes. Stop the Brain and [back up the full instance](#back-up-and-recover-a-local-brain), including the manifest and lockfile.
2. Rehearse on an isolated copy with external integrations disconnected. Set `@rizom/brain` to the exact target in `package.json`, run `bun install` and compare `bunx brain --version` with the target. Review the lockfile changes. Updating the global CLI alone doesn't upgrade this instance.
3. Start the copy with `bunx brain start`. Verify sign-in, a recent note and its audience, the saved files and any preview you rely on. Don't switch over if checks fail. Keep the original stopped while testing a copy of its state.
4. For the real upgrade, repeat with a fresh backup and the reviewed manifest and lockfile. Install with `bun install --frozen-lockfile`. If recovery is necessary, stop the new version and restore the matching pre-upgrade state and software together. A version downgrade alone doesn't undo a database migration.

### <a name="portfolio-to-case-study"></a>Portfolio projects: move `project/` to `case-study/`

This applies when you upgrade from a version before 0.2.0-alpha.1171 and `brain-data/project/` holds portfolio projects. Their type is `case-study`, and `project/` is the folder of work briefs. The upgrade changes the type of the entries in the database, but it does not move the files.

1. With the brain stopped and backed up, and before starting the new version, move every file from `brain-data/project/` to `brain-data/case-study/`, keeping its name.
2. Where your own configuration or site code names the type `project` and means the portfolio, change it to `case-study`.
3. Start the new version and check the portfolio entries in Studio.

**If you started the new version without moving them,** the files do not read as work briefs. The brain renames each one to `project/<name>.md.invalid`, notes the reason in `brain-data/.import-errors.log` and stops reading it. The entries stay in the database as case studies, without a file. To recover, stop the brain, move each `project/<name>.md.invalid` to `case-study/<name>.md` and start it again: the brain reads the file as that entry's. If `case-study/<name>.md` already exists, the entry was saved after the upgrade. Keep that file and compare the two before you remove the old one.

### Managed deployments

For a managed deployment, use the operator's release and recovery process instead. See [deployment snapshots](../../packages/brain-cli/docs/deployment-guide.md#pre-deploy-rollback-snapshot).

## A week later

Verify a recent note and its visibility in both Studio and the exported file. Check that you can locate the latest backup.

- **Content in a folder and in git**, readable without the brain.
- **Deploys on push**, with a backup of the brain's state before each one.
- **A known version**: compare `bunx brain --version` with the version pinned in `package.json`.

Exact steps: [Getting started](../../packages/brain-cli/docs/getting-started.md), [CLI reference](../../packages/brain-cli/docs/cli-reference.md).
