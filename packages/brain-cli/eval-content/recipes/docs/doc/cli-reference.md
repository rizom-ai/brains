---
title: "CLI Reference"
section: "Run a brain"
order: 120
slug: "cli-reference"
description: "Look up brain init, start, vault, chat, tool and other commands"
---

# CLI Reference

The `brain` CLI scaffolds brain instances, boots them, runs diagnostics and evals, and can proxy commands to local or remote brains.

## Installation

```bash
bun add -g @rizom/brain
```

## Core commands

Use `brain help <command>` or append `--help` to see one command's usage and flags, for example `brain package create --help`.

### `brain package api [query]`

Search the offline authoring contract bundled with this CLI. With no query it lists public entry points. Search by symbol (case-insensitive), read a full entry, or find a phrase:

```bash
brain package api defineRead
brain package api capabilities
brain package api connections.status
brain package api system_transition
brain package api @rizom/site
brain package api durable jobs
```

### `brain package create <family> <name>`

Create a standalone extension, not a brain instance. The service starter declares a Trusted read and tests the direct and agent routes. Use `brain package api defineAction` for writes or `brain package api capabilities` to find shared routes and their requirements. Choose one starter:

```bash
brain package create service @example/my-calendar
brain package create entity bookmarks
brain package create interface my-webhook
brain package create site @example/my-site
```

Use a lowercase name starting with a letter, with digits and hyphens allowed. An npm scope stays in `package.json`, so the first example writes `my-calendar/`. The scope is optional for a service, entity or interface. A site needs one: a brain loads `site.package` only when the name is scoped (`@scope/name`). The directory must not already exist. The command writes source, a test, and build configuration without installing dependencies or contacting a brain.

```bash
cd my-calendar
bun install
bun run check
bun test
bun run build
```

`bun run check` typechecks source and tests without emitting files. `bun test` runs the tests. `bun pm pack` builds the starter automatically before creating the tarball. The starter uses the invoking CLI's Brain version and, for sites, its matching Site SDK. No API key is needed. See the [package quickstart](/docs/package-quickstart) to add content, durable jobs, and configuration.

Existing projects are not rewritten. See [upgrading a generated starter](https://github.com/rizom-ai/brains/blob/main/docs/public-release/AUTHORING_0.2_MIGRATION.md#upgrading-a-generated-starter) for the test config, scripts and version changes.

### `brain init <directory>`

Scaffold a new brain instance. Interactive setup asks for a production domain unless you supply `--domain`. Leave it blank for local use. Set `domain` in `brain.yaml` before deploying; for a subdomain, read [what works there](/docs/deployment-guide#subdomain) first. For Git sync, set `GIT_SYNC_TOKEN` in `.env` to a token with read and write access to the content repository.

```bash
brain init mybrain
brain init mybrain --recipe team
brain init mybrain --domain mybrain.example.com
brain init mybrain --content-repo github:user/brain-data
brain init mybrain --backend none         # default: env vars only, no secret store
brain init mybrain --deploy --domain mybrain.example.com
brain init mybrain --openai-api-key sk-...
brain init mybrain --no-interactive
```

**Options**

| Flag                        | Default       | Description                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--recipe <name>`           | `personal`    | Scaffold recipe: `headless`, `personal`, `professional`, or `team`                                                                                                                                                                                                                                       |
| `--domain <domain>`         | —             | Production domain                                                                                                                                                                                                                                                                                        |
| `--content-repo <repo>`     | —             | Git repo for content sync                                                                                                                                                                                                                                                                                |
| `--backend <name>`          | `none`        | Secret backend. `none` (default) emits no `@plugin` directive — varlock load resolves every value from `process.env` (in CI, usually GitHub Actions secrets). Bitwarden-backed apps are migrated with `brain secrets:push --push-to bitwarden`, which rewrites `.env.schema` with pinned Bitwarden refs. |
| `--deploy`                  | `false`       | Include `config/deploy.yml`, the Kamal hook, the config extraction script, `deploy/Dockerfile`, the deploy scripts, and the publish, deploy and provision GitHub workflows                                                                                                                               |
| `--regen`                   | `false`       | Only with `--deploy`: rewrite every generated deployment file of an existing instance from the current templates and `.env.schema`, including `config/deploy.yml`. `brain.yaml`, `.env.schema`, and other existing files are kept.                                                                       |
| `--openai-api-key <key>`    | —             | Pre-fill `.env` with `OPENAI_API_KEY=<key>`                                                                                                                                                                                                                                                              |
| `--anthropic-api-key <key>` | —             | Pre-fill `.env` with `ANTHROPIC_API_KEY=<key>`                                                                                                                                                                                                                                                           |
| `--google-api-key <key>`    | —             | Pre-fill `.env` with `GOOGLE_GENERATIVE_AI_API_KEY=<key>`                                                                                                                                                                                                                                                |
| `--model <model>`           | `gpt-6-luna`  | Chat model written to `brain.yaml`; key flags must cover it and the embedding model                                                                                                                                                                                                                      |
| `--image-model <model>`     | `gpt-image-2` | Image model written to `brain.yaml`                                                                                                                                                                                                                                                                      |
| `--no-interactive`          | `false`       | Skip interactive prompts and use only supplied flags                                                                                                                                                                                                                                                     |

**Generated files**

| File                                    | Always                                | With `--deploy`                       |
| --------------------------------------- | ------------------------------------- | ------------------------------------- |
| `brain.yaml`                            | Yes                                   | Yes                                   |
| `package.json`                          | Yes                                   | Yes                                   |
| `README.md`                             | Yes                                   | Yes                                   |
| `.env.example`                          | Yes                                   | Yes                                   |
| `.env.schema`                           | Yes                                   | Yes                                   |
| `.gitignore`                            | Yes                                   | Yes                                   |
| `tsconfig.json`                         | Yes                                   | Yes                                   |
| `seed-content/`                         | Yes                                   | Yes                                   |
| `src/site.example.tsx`, `src/theme.css` | Site recipes (`professional`, `team`) | Site recipes (`professional`, `team`) |
| `.env`                                  | Only when a key is provided           | Only when a key is provided           |
| `config/deploy.yml`                     | —                                     | Yes                                   |
| `.kamal/hooks/pre-deploy`               | —                                     | Yes                                   |
| `scripts/extract-brain-config.rb`       | —                                     | Yes                                   |
| `deploy/Dockerfile`                     | —                                     | Yes                                   |
| `deploy/scripts/*.ts`                   | —                                     | Yes                                   |
| `.github/workflows/publish-image.yml`   | —                                     | Yes                                   |
| `.github/workflows/deploy.yml`          | —                                     | Yes                                   |
| `.github/workflows/provision.yml`       | —                                     | Yes                                   |

The `deploy/scripts/` helpers are the ones the deploy and provision workflows run: `create-predeploy-backup.ts` with its parts `predeploy-backup-capture.ts`, `predeploy-backup-remote-steps.ts` and `predeploy-backup-report.ts`, `deploy-log.ts`, which keeps the brain's log and the proxy's requests [out of the workflow log](/docs/deployment-guide#failed-deploy), `install-health-watchdog.ts`, `install-nightly-backup.ts` (run by hand), `keep-brain-config.ts`, `origin-firewall.ts`, `place-restored-brain.ts` (run by hand, to [restore a deployed brain](/docs/deployment-guide#restore-deployed-brain)), `prepare-brain-volume.ts` (run by hand), `provision-server.ts`, `pull-local-models.ts`, `reload-homeserver.ts`, `restore-homeserver.ts` (run by hand), `update-dns.ts`, `verify-host.ts`, `write-ssh-key.ts`, the shared Hetzner and Cloudflare clients `hetzner-api.ts` and `cloudflare-api.ts`, and the shared `helpers.ts`.

Running `brain init` on an existing directory creates only missing files, and refreshes generated deployment files it recognizes as stale; an existing `brain.yaml` keeps its selection and domain.

### `brain cert:bootstrap`

Issue a Cloudflare Origin CA certificate for the `domain:` declared in `brain.yaml`.

```bash
cd mybrain
brain cert:bootstrap
brain cert:bootstrap --push-to gh
```

The command writes `origin.pem` and `origin.key` into the current directory, then switches the Cloudflare zone to Full (strict). Use `--push-to gh` to push the cert and key into GitHub Actions secrets via the `gh` CLI; without `--push-to`, the files stay local and you handle storage yourself.

### `brain secrets:push`

Sync the local secrets from the current instance into GitHub Actions secrets or Bitwarden Secrets Manager. Reads the local schema plus values from `.env`, `.env.local`, and `process.env`, and skips any backend-bootstrap section keys.

```bash
cd mybrain
brain secrets:push --push-to gh
brain secrets:push --push-to gh --all
brain secrets:push --push-to gh --only OPENAI_API_KEY,HCLOUD_TOKEN
brain secrets:push --push-to gh --dry-run

# Bitwarden Secrets Manager
brain secrets:push --push-to bitwarden
brain secrets:push --push-to bitwarden --dry-run
```

Use `--all` to include extra keys from the local `.env` / `.env.local` files, `--only` to push a specific allowlist, and `--dry-run` to preview the push without writing anything. Dry runs split skipped keys into "Required before first deploy" and "Safe to ignore for now" so you can see which secrets still block an initial deploy.

For `--push-to bitwarden`, install/login requirements are:

- official `bws` CLI available on `PATH`
- `BWS_ACCESS_TOKEN` exported for a Bitwarden Secrets Manager machine account with read/write access

The Bitwarden project name is inferred from the current instance directory name. Missing projects are created automatically. Secret values are written through the Bitwarden SDK instead of CLI arguments, and `.env.schema` is updated with `bitwarden("<uuid>")` references plus the Varlock Bitwarden plugin wiring.

For multiline secrets such as `KAMAL_SSH_PRIVATE_KEY`, prefer file-backed values instead of shell heredocs:

```bash
KAMAL_SSH_PRIVATE_KEY_FILE=~/.ssh/id_ed25519
brain secrets:push --push-to gh
brain secrets:push --push-to bitwarden
```

`brain secrets:push` resolves `<SECRET>_FILE` by reading the file contents and pushing those exact bytes as `<SECRET>`. `.env.local` takes precedence over `.env`, and `~/...` paths resolve against the operator home directory. That is the preferred reproducible path for multiline keys. GitHub pushes continue to leave TLS cert PEMs to `brain cert:bootstrap`; Bitwarden pushes include PEMs when they are present in `.env.schema` because Bitwarden becomes the source-of-truth backend.

Generated deploy workflows resolve `.env.schema` with Varlock, retry compact resolution, mask resolved non-bootstrap values before exporting them to `$GITHUB_ENV`, and use multiline-safe `$GITHUB_ENV` entries. In Bitwarden mode, GitHub Actions should keep only the `BWS_ACCESS_TOKEN` bootstrap secret.

### <a name="brain-backup"></a>`brain backup` and `brain restore`

Local operator commands for a [recovery drill](/guides/self-hosting#rehearse-an-encrypted-local-restore). Not available over `--remote`. Set the original `BRAIN_ENCRYPTION_KEY` and a separate `BRAIN_BACKUP_KEY` (32 random bytes, unpadded base64url) for these commands only.

```bash
# From the stopped instance; /private/points must already exist outside it.
# Omit --domain when brain.yaml has none.
brain backup --stopped --domain example.org --store /private/points
# Or from a running instance that is its own btrfs subvolume.
brain backup --live --domain example.org --store /private/points
# From a clean directory with the same CLI release and both keys.
brain restore <snapshot-id> --domain example.org --store /private/points --to /private/rehearsal
```

`--stopped` confirms you stopped every writer and disabled restarts. The command checks open databases and takes a maintenance lease; it cannot stop external file writers for you. A brain lease that stopped renewing without being released, as after a crash or `kill -9`, refuses the backup. If no brain runs on the database, `--ignore-stale-heartbeat` continues past it, as for the `assets:*` commands; a fresh lease still refuses. The snapshot omits that dead lease and the instance keeps it. Allow disk space for a private plaintext staging copy and a separate encrypted point. If the process is killed, protect and remove abandoned `.brain-stage-*` directories after checking that no capture or restore is running.

`--live` backs up a running brain without pausing it. It takes one atomic btrfs snapshot beside the instance, repairs that private copy as after a power loss, captures it and deletes it. The instance directory must be a btrfs subvolume holding all of `data/` and `brain-data/`, its parent directory must be writable and on the same filesystem, and `btrfs` (btrfs-progs) must be installed; a mount or nested subvolume inside the instance refuses. The recovery point holds every write the brain had acknowledged when the snapshot was taken. The running brain keeps its lease, databases and checkout untouched. If Git was caught mid-write, staged changes come back as unstaged edits; a snapshot that caught a commit before its object reached the disk is retaken, up to three times, and history that stays damaged refuses the backup. An `assets:*` maintenance command in progress refuses it too: wait and retry.

`--runtime <dir>` with `--live` backs up a **deployed** brain. Run it from one btrfs subvolume that holds the directories the deploy configuration mounts: `brain-state/`, `brain-runtime/`, `brain-data/` and `brain.yaml`. `<dir>` is the image directory with `package.json` and `bun.lock`, `/app` in the published image. A separate container from the brain's own image can do this with no network and no extra privileges, given that volume and both keys. The recovery point has the standard local layout. Predeploy copies in `brain-state/backups/` and the browser files in `brain-config/` are left out; any other unknown directory refuses by name. The Deploy workflow can create that volume; see the [deployment guide](/docs/deployment-guide#live-backup-volume).

With the `matrix` bundle, `--live --runtime` also captures the **Matrix homeserver** from `brain-matrix/`, in the same instant: its configuration, which holds its secrets, its database and the files people sent. In the recovery point they are in `matrix/`. The homeserver's own predeploy copies are left out, and so are the brain's Matrix devices, which make themselves anew from the recovery keys the brain holds. `--stopped` refuses such a brain, because it cannot tell whether the homeserver is stopped too.

The supported inventory is `brain.yaml`, `package.json` with a matching exact `@rizom/brain` pin, `bun.lock`, `brain-data/` (including a self-contained `.git/` if present), optional `src/`, `seed-content/` (`seedContentPath` may name only this directory, as `brain init` writes it), `tsconfig.json`, `.env.schema` and the instance's `.gitignore`, plus `data/{brain,brain-jobs,conversations,runtime-state}.db`, `data/auth/auth.db` and, after `brain assets:migrate`, its run record `data/binary-asset-migration.json`. The administrator must confirm there is no other durable state. This does not cover custom storage, remote primaries, replicas, linked Git worktrees, deployment secrets, software artifacts or additional services. A file in `brain-data/` is kept under any name that is UTF-8 text. A symbolic link there is kept as a link, and what it leads to is not in the recovery point; a link anywhere else, or in `.git/`, refuses the backup. The temporary upload store, `data/upload/`, is never archived: the backup leaves it out and prints how many uploaded files it left out, and the restored directory has no upload store. The input of an unfinished job, such as a note import, is not kept either; the recovery plan's exception for those inputs is not built yet. Files that `data/auth/auth.db` replaced, such as `oauth-sessions.json` and `a2a-signing-key.jwk`, are left out too: old brains still have them, but no brain reads them. Other unknown storage under `data/` still refuses the backup. A refusal names the setting, variable, file or folder at fault. `embeddings.db` is rebuilt rather than copied.

The printed ID names one encrypted directory. Keep the whole directory together. Restoration requires the original keys, expected domain, exact version and an unused destination outside the store. A brain without a domain in `brain.yaml` is backed up, restored and approved without `--domain`; its `BRAIN_ENCRYPTION_KEY` fingerprint then identifies it, and a snapshot of a brain with a domain still needs that domain. No service, job, Git transfer or automatic cutover is started.

Before the new directory becomes visible, `restore` invalidates browser sessions, notification bindings, pending WebAuthn challenges, setup links, Drive app passwords, authorization codes and refresh tokens in the verified copy. It replaces the active OAuth signing key so the restored brain rejects old access tokens. External verifiers may still cache the original public key. A restored Matrix homeserver signs every app out when it first starts, before it answers, and forgets the one-time encryption keys; start it before the brain, as the deploy does. The source, encrypted point, users, passkeys, OAuth client registrations and A2A peer key are unchanged. If any step fails, no destination is published. Review account suspensions, passkeys, grants and integrations against current records before enabling access.

### <a name="brain-backup-upload"></a>`brain backup upload`, `list` and `download`

Keep encrypted recovery points in a private S3 bucket, such as Cloudflare R2. Use **one bucket per brain**. Not available over `--remote`.

```bash
brain backup upload <snapshot-id> --store /private/points
# On any machine, with the same settings and both keys:
brain backup list
brain backup download <snapshot-id> --store /private/points
```

| Variable                            | Value                                                                |
| ----------------------------------- | -------------------------------------------------------------------- |
| `BRAIN_BACKUP_S3_ENDPOINT`          | For R2 in the EU, `https://<account-id>.eu.r2.cloudflarestorage.com` |
| `BRAIN_BACKUP_S3_BUCKET`            | The bucket name                                                      |
| `BRAIN_BACKUP_S3_ACCESS_KEY_ID`     | A key limited to this bucket                                         |
| `BRAIN_BACKUP_S3_SECRET_ACCESS_KEY` | Its secret                                                           |
| `BRAIN_BACKUP_S3_REGION`            | Optional; `auto` by default, which R2 expects                        |

`BRAIN_BACKUP_KEY` and `BRAIN_ENCRYPTION_KEY` are needed as for `brain backup`. Keep both outside the server and the bucket: without them no copy can be read.

- `upload` sends the encrypted blocks, reads each one back and compares it, and writes the manifest last. An interrupted upload is not listed; run it again to finish. The local copy is kept.
- `list` prints capture time, ID and domain, newest first. An entry that cannot be read with these keys is named, not hidden.
- `download` publishes the point in the local store only when every block is there and proves to belong. `brain restore` checks the contents.

None of them deletes or replaces an object. Set the bucket to **lock** objects against deletion and to expire them afterward. Without a lock, whoever holds the upload key can delete every copy.

A failure ends with the kind of error in brackets, such as `(AccessDenied)`. Just after R2 is switched on for an account, its address can refuse connections with `(TLSHandshakeFailed)` for some minutes; wait and run the command again.

### <a name="brain-recovery-exports"></a>`brain recovery exports`

Run this read-only command in the restored directory while it is on hold. It compares pending writes and deletions with standard Markdown files, their last synced bytes when available, staged changes and the saved local Git checkpoint. It never contacts the remote, starts the app, writes an export or clears an intent. A match is evidence, not a choice of which version wins.

The report numbers entries instead of printing private names or content. To identify them, run this query privately against `data/brain.db` in a read-only SQLite client:

```sql
SELECT entity_type, entity_id, operation, revision
FROM entity_export_intents ORDER BY entity_type, entity_id;
```

Inspect the actual files, index and history. Check binary files, sidecars, YAML, translations and custom placements manually; the offline command cannot load the live registry. Preserve any divergent edits outside the checkout and reconcile them before allowing normal sync. Resolve interrupted Git operations in isolation. Check the remote separately before reconnecting it.

### <a name="brain-recovery-approve"></a>`brain recovery approve`

`brain restore` places the new copy on **recovery hold** before publishing it. The matching CLI blocks startup, workers, chat, tools and the Git broker. Static help, version, `brain assets verify` and `brain recovery exports` remain available. Inspect the files and databases offline. Keep the old host isolated and automatic restarts disabled. A job marked pending at capture may already have been delivered; check provider records, not just expired leases. Leave the startup hold in place for unresolved access, deletions, Git exports or external work that can still run automatically.

Two kinds of delivery stay suspended individually **after** startup approval:

- Restored queued publications, including newsletters, do not enter the send queue. The pipeline records a saved provider receipt without sending again. Otherwise the queued item moves to **May have gone out**. Check the provider before choosing **Send again…** for that item in Publishing. An item that publishes inside the brain, such as a post, moves to **Failed**, and **Retry** queues it again.
- Pending or interrupted account invitations move to **Failed**. Even after a restart, the delivery supervisor will not automatically issue a new setup link for them. After verifying the recipient and delivery history, an Admin can **Resend** one invitation.

For an invitation, **Failed** can mean the outcome is unknown. It does not prove that nothing was sent. These holds do not cover arbitrary jobs, new account setup emails or third-party integrations.

For an approved replacement only, run this from the restored directory with the same CLI version:

```bash
brain recovery approve <snapshot-id> --domain example.org --reconciled  # no --domain if brain.yaml has none
```

When exports are pending, run `brain recovery exports` again after your edits and add the reported `--reviewed-exports <fingerprint>` to the approval command. Approval recomputes the fingerprint over this snapshot, pending revisions and source, sync bases, configuration, checkout bytes and local Git state. A stale review cannot release the hold. No fingerprint is needed with an empty queue.

`--reconciled` is your confirmation, not an automated check. The command checks the snapshot ID, domain, configuration and version, then removes the local hold without starting anything. The next normal start may run jobs and transfer Git changes. Keep network controls in place until cutover. Do not delete `data/restore-hold.json` by hand or run other software against the copy: this CLI guard does not stop external programs. If the hold is damaged, restore again to a new directory.

### <a name="brain-auth-new-setup-link"></a>`brain auth new-setup-link`

Print a new first setup link while nobody can sign in to the brain yet, and end the one before it, a mailed link included. Use it when the mail never arrived, for example because `MAIL_TO` was mistyped. Run it in the instance directory on the machine the brain runs on; the brain can keep running. It has no `--remote` form and is not a tool, so nobody can end a mailed link over the network.

```bash
cd mybrain
brain auth new-setup-link
```

Whoever opens the link first becomes the owner. It works once, for as long as any first setup link (24 hours by default). A restart or redeploy does not end it: while it is active the brain sends and logs no other. After it expires unused, the next start sends or logs a new one as usual. Once someone can sign in the command refuses.

### <a name="brain-auth-reset-passkeys"></a>`brain auth reset-passkeys`

**Last resort, not a single-user reset.** Try [account recovery](/docs/access) first. Stop the instance and back up its full state before using one of the alternatives below.

Break-glass recovery for lost or compromised auth passkeys. This is a local-only destructive command that atomically clears passkey credentials and claims, linked brains people sign in through, WebAuthn challenges, auth sessions, authorization codes, refresh tokens, and active global setup links from `auth.db`. It preserves users, their other identities, OAuth clients, and signing keys. Legacy JSON/JWK backup files are never read or modified.

```bash
cd mybrain
# Stop the running brain first. Use the instance's installed CLI.
bunx brain auth reset-passkeys --yes
# For a non-default auth directory, use --storage-dir <path> instead of relying on the default.
```

After running it, restart the brain. On boot, the auth service detects that nobody can sign in any more and logs a fresh one-shot `/setup` URL. Auth storage must stay outside `brain-data`; the command refuses to modify paths under `brain-data`.

### `brain auth reinitialize-access`

Break-glass recovery for exact interface access. It replaces DB-backed Admin/trusted grants and Anchor bindings from the current `brain.yaml`, revokes active browser sessions and refresh tokens, and records the recovery in auth audit history. It preserves users, people, identities, passkeys, OAuth clients, signing keys, and external-peer links.

```bash
cd mybrain
# Stop the running brain first.
brain auth reinitialize-access --yes
brain auth reinitialize-access --yes --storage-dir ./data/auth
# Restart to load the new DB projection.
```

Ordinary startup seeds exact `admins`, `trusted`, and `anchors` entries only on first initialization and never reapplies changed configuration. Use this explicit command when access recovery must deliberately make the current configuration authoritative again. Pattern rules and shared-space selectors remain contextual configuration policy; the command handles exact principal entries only. Auth storage must stay outside `brain-data`.

### `brain ssh-key:bootstrap`

Create or reuse a deploy SSH key locally, ensure the matching public key exists in Hetzner, and optionally push the private key into GitHub Actions secrets.

```bash
cd mybrain
brain ssh-key:bootstrap
brain ssh-key:bootstrap --push-to gh
```

The command reads `HCLOUD_TOKEN`, `HCLOUD_SSH_KEY_NAME`, and optionally `KAMAL_SSH_PRIVATE_KEY_FILE` from `.env.local`, `.env`, or `process.env`.

Behavior:

- creates an ed25519 keypair when the configured private key file does not exist
- derives and validates the public key from the private key
- creates the Hetzner SSH key when `HCLOUD_SSH_KEY_NAME` is missing there
- refuses to continue if Hetzner already has that key name with different public key bytes
- with `--push-to gh`, pushes the private key contents to GitHub as `KAMAL_SSH_PRIVATE_KEY`

Recommended local contract:

```bash
HCLOUD_SSH_KEY_NAME=mybrain-deploy
KAMAL_SSH_PRIVATE_KEY_FILE=~/.ssh/mybrain_deploy_ed25519
```

After the first bootstrap, `brain secrets:push --push-to gh` remains the generic resync path.

### `brain start`

Start the brain from the current directory.

```bash
cd mybrain
brain start
brain start --startup-check    # run plugin registration and ready hooks, then exit
```

This boots the configured interfaces and services for the local instance. To boot with the chat REPL attached, use [`brain chat`](#brain-chat).

**Options**

| Flag              | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--startup-check` | Load configured plugins, run `onRegister` and `onReady`, then exit. Does not start the HTTP server, daemons or job workers, and does not require provider keys. It does write: it opens the instance's databases and creates default entries such as prompts. With a content repository configured (`plugins.directory-sync.git`) it also starts the Git process, which can clone or check out the repository, and commits and pushes pending content changes to the remote. Without one, the Git process commits pending content changes to the local history kept in `brain-data/`. For a CI smoke test of an external plugin, use an instance without a content repository. |

### `brain chat`

Start the brain and open the local chat REPL.

```bash
brain chat
```

`brain chat` also honors `--startup-check`, with the same behavior as `brain start`, including its writes.

### `brain eval [args...]`

Run the `eval` script of the current directory's `package.json`, passing the arguments through. The directory needs an eval config (`brain.eval.yaml`, `eval.yaml`, or `brain.eval.config.ts`) and its own `eval` script: the published package does not include an eval runner.

```bash
brain eval
brain eval --compare
brain eval --baseline
```

### `brain diagnostics <subcommand>`

Run diagnostics helpers exposed by the runtime.

```bash
brain diagnostics search
brain diagnostics usage
```

Subcommands:

- `search` — inspect search distance distribution for threshold tuning
- `usage` — aggregate `ai:usage` events from the log file; requires `logFile` in `brain.yaml`

### `brain config migrate`

Preview the deterministic migration from a legacy built-in model/preset configuration to
the canonical explicit-bundle format.

```bash
cd mybrain
brain config migrate
brain config migrate --recipe professional
```

The command reads `brain.yaml`, prints the proposed canonical YAML, and never writes the
file. It preserves instance-owned site/theme choices, seed paths, capability additions
and removals, plugin config, permission overrides, secret references, and comments where
the YAML syntax permits. A `brain.yaml` that already lists canonical bundle IDs but has no
`bundleContract` is ambiguous: pass `--recipe <name>` (`headless`, `personal`,
`professional`, or `team`) to name the reviewed target. Review the output, then apply it
deliberately with the matching runtime version.

### <a name="brain-assets"></a>`brain assets:migrate`, `brain assets:verify`, `brain assets:reconcile`

Offline maintenance for images and PDFs. Stop the brain first: each command opens the
local entity database (default `<data dir>/brain.db`, or `--database <path>`) and refuses
to run while a live process holds it. `--ignore-stale-heartbeat` continues past a lease a
crash left behind; a fresh lease still refuses.

```bash
cd mybrain
brain assets:migrate --dry-run
brain assets:migrate
brain assets:verify --brain-data ./brain-data
brain assets:reconcile --dry-run
```

- `assets:migrate` moves images and PDFs stored inline in the database into durable
  assets. `--dry-run` decodes every inline row and reports without writing, and fails
  while any row would be blocked; a real run refuses to start while any is. Each run is
  appended to a manifest (default `binary-asset-migration.json` beside the database, or
  `--manifest <path>`).
- `assets:verify` checks a migrated database: every image and document reference
  resolves to one intact asset and no inline rows remain. With `--brain-data <dir>` it
  also compares each mirrored file in the synced content directory with the stored bytes.
- `assets:reconcile` restores image and PDF rows and assets from the synced content
  directory (`--from <dir>`, default `brain-data`). `--dry-run` reports what it would
  restore. Mismatches and unrecoverable records are reported for an operator.

### `brain pin`

Create a local `package.json` that pins `@rizom/brain` to the current version and then run `bun install`.

Use this when you started with a global install and want a locally pinned runtime.

```bash
brain pin
```

### `brain tool <toolName> [inputJson]`

Invoke a tool by its exact name, with JSON input, in a local brain booted for the call.

```bash
brain tool system_status
brain tool system_search '{"query":"recent posts","scope":{"kind":"all"}}'
brain tool system_delete '{"entityType":"note","id":"old-note"}' --yes
brain tool system_search '{"query":"recent posts","scope":{"kind":"all"}}' --permission public
```

| Flag                   | Description                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `--yes`                | Approve a confirmation the tool asks for in the same process; without it the command stops |
| `--permission <level>` | Run the call as `public`, `trusted`, or `admin` (default: Admin, like other CLI commands)  |

Both flags work only with the bundled runtime; a project with its own runner refuses them.

### <a name="brain-vault"></a>`brain vault <folder>`

Sync a local folder with a running Brain through its Drive. Use a Trusted or Admin account with Drive access. Start with an empty folder and review the first plan. A new note without `visibility` is **Public**. [Set the audience before syncing](/docs/visibility#before-sync).

```bash
# First connection: substitute your Brain's address. Review the browser confirmation.
brain vault ~/brain --address yourbrain.example --connect --once
# After a successful first sync, follow changes until Ctrl+C.
brain vault ~/brain
```

`--once` exits after one sync. `--json` is the editor protocol. `--yes` accepts the first plan without review; omit it when checking a new folder. Changes and deletions can propagate in both directions. See [Drive sync, conflicts and exit codes](/docs/drive-and-obsidian#brain-vault).

### `brain help`

Show help. When run from a directory with `brain.yaml`, the CLI also attempts to discover brain-specific commands.

### `brain version`

Show the installed CLI version.

## Brain-specific commands

Any command that is not one of the built-ins above is treated as a brain-specific command.

Examples:

```bash
brain status
brain search wetlands
```

These are resolved from the running brain's tool registry. Available commands depend on selected bundles, additions/removals, and enabled plugins.

Arguments fill the tool's input fields in order, and a flag sets a field by name: `brain search --query wetlands` is `brain search wetlands`. A switch field takes the flag alone. A flag that names none of the tool's fields is refused once the brain has found the tool, with the nearest field suggested.

## Remote mode

Use `--remote` to run brain-specific commands against a deployed brain over MCP HTTP instead of booting a local instance.

```bash
# Basic mode (default): chat and confirm only
brain --remote https://mybrain.example.com help
brain --remote https://mybrain.example.com chat "What have I written about wetlands?"
# Continue with the conversationId from the reply
brain --remote https://mybrain.example.com chat "And in 2025?" --conversationId "$CONVERSATION_ID"

# Debug mode only; actual commands depend on plugins and permissions
brain --remote https://mybrain.example.com search --help
brain --remote https://mybrain.example.com status
brain --remote https://mybrain.example.com search "topics"
brain --remote https://mybrain.example.com search wetlands --scope '{"kind":"type","entityType":"note"}'
brain --remote https://mybrain.example.com system_job_status --jobId "$JOB_ID"
```

| Flag              | Description                                                                         |
| ----------------- | ----------------------------------------------------------------------------------- |
| `--remote <url>`  | Remote brain: a bare domain or URL; `/mcp` is appended when missing                 |
| `--token <token>` | Auth token for remote MCP HTTP; falls back to the `BRAIN_REMOTE_TOKEN` env variable |

Remote mode uses the CLI names advertised by the running brain, such as `search` for `system_search`. If an older brain does not advertise them, use the tool suffix.

Use the exact MCP tool name in scripts. Remote lookup tries exact names, then declared CLI names, then unique suffixes. Ambiguous shortcuts fail with the matching tool names. For local and remote commands, use quoted JSON for object and array fields. `brain search wetlands` defaults to all types; raw `system_search` calls must include `scope`.

A failed remote call exits nonzero and reports the error on stderr. A pending confirmation exits zero but **is not a completed action**. Check `needsConfirmation` before reading `data`. For a conversational approval pass the returned `args.approvalId` and `args.conversationId` to `confirm` with `--confirmed=true` or `--confirmed=false` according to the user's decision.

Remote mode applies only to brain-specific commands. `chat` with a message is one: it sends the message to the remote brain and prints the reply. Without a message, `brain chat` is the interactive terminal chat, which runs locally. Other built-in commands such as `brain init`, `brain start`, and `brain tool` run in the local process and refuse `--remote` rather than boot a second brain against the same data.

## Global options

| Flag              | Description                                                       |
| ----------------- | ----------------------------------------------------------------- |
| `--help`, `-h`    | Show help                                                         |
| `--version`, `-v` | Show version                                                      |
| `--remote <url>`  | Run a brain-specific command against a deployed brain (see above) |
| `--token <token>` | Auth token for `--remote`                                         |
