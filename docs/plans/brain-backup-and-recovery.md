# Back up and recover a whole brain

## Status

**Slice 1 has shipped; slice 2 captures from filesystem snapshots.** `brain backup --stopped` and `brain restore` back up and restore a stopped local brain without a remote (`245d428c78`). A restore stays offline until an operator approves it, invalidates copied sessions and tokens, holds restored deliveries individually and requires a current review of pending exports (`f6f4f56769`, `ca09f6b504`, `e0a6a45cdc`, `81917fc535`). Verifying content backups without a Git repository is in review in #1588. Off-server protection and the fleet release gate remain open.

If the server and its disks disappear, an operator can restore the same brain on a clean server without a Git remote or help from the old machine. The operator selects **one recovery point**, not a timestamp for each database.

Keep the existing SQLite/libSQL files. Treat `runtime-state.db` as durable, private state. Git remains optional content sync. No database consolidation, engine change or fleet repository migration is required.

**Routine backups must not interrupt service.** Users keep reading and writing. A backup that cannot establish a consistent point yields and retries; it never restarts the brain, switches it to read-only or silently falls back to a stopped backup. A read-only filesystem snapshot meets this on a development brain at 12 writes per second (§3); fleet hosts do not yet have a snapshot-capable filesystem.

**Proposed defaults, not guarantees:** encrypted off-server storage on Cloudflare R2, at most one day of lost edits in the first release (nightly and predeploy captures), one hour once uninterrupted 30-minute captures are proven, and a replacement serving verified reads and writes within two hours of declaring recovery. Measure both on a representative brain before promising either. Semantic search may finish rebuilding later.

## What exists and what is missing

At `e0d720bbf2`, the [predeploy rollback snapshot](../../packages/brain-cli/docs/deployment-guide.md#pre-deploy-rollback-snapshot) keeps five verified copies on the same server. `shared/deploy-support/src/deploy-scripts/create-predeploy-backup.ts` checks each database, assets and Git state. It captures databases sequentially while the runtime is live. An idle queue and six successful integrity checks do not prove that all six represent the same instant.

For example, a post can be queued in the entity snapshot, published, then have its completed attempt cleared before runtime state is captured. Restoring that combination could publish it twice. Even a perfectly consistent snapshot cannot tell us what a provider accepted **after** the snapshot.

Reuse the existing capture and verification code, not its assumption that `origin` is reachable. Check the separate work at `025fbd639e` before duplicating no-repository support. This plan covers the off-host restore work raised in [Turso salvage, phase 7](./turso-salvage.md). Keep the existing local rollback procedure available independently.

## 1. Enroll a brain → know what must survive

Resolve the instance’s actual paths and enabled services. The deployment mounts in `shared/deploy-support/src/kamal-deploy.yml` are defaults, not a complete inventory for every self-hosted brain.

| Include in one recovery point  | What to verify on restore                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brain.db`                     | Entity revisions, visibility, asset chunks and hashes, pending file exports and mutation receipts.                                                                                                          |
| `conversations.db`             | Messages, participants, history and summary progress.                                                                                                                                                       |
| `auth.db` when auth is enabled | People, Anchor, roles, passkeys, signing material, grants and audit records. Restore privately; recheck authority before reopening access.                                                                  |
| `runtime-state.db`             | Sealed settings, approvals, publication receipts, budgets and integration cursors. Apply §2.                                                                                                                |
| `brain-jobs.db`                | Accepted requests, results, attempts and batch membership. Preserve the records without authorizing replay (§5).                                                                                            |
| Content directory              | Exact files, including uncommitted edits. If Git exists, include local history, refs, index, worktree changes and checkout binding. Support no Git, no first commit, no upstream and an unreachable remote. |
| Instance and enabled services  | Matching `brain.yaml`, software/image digest, lockfile and custom code where needed, durable plugin paths, and the homeserver’s supported backup, media, configuration and keys when Matrix is enabled.     |

Rebuild `embeddings.db` from entities with the original embedding model, as supported by `shell/entity-service/src/embedding-index-coordinator.ts`. The manifest records only that instruction (`packages/brain-cli/src/lib/backup-manifest.ts`), not which model; slice 2 adds the model identity so a restore rebuilds with the same one. Exclude reproducible builds, downloaded models, caches, sockets and prior backups. Keep the existing predeploy embedding capture until the rebuild drill passes. Retain the matching software artifact or a verified way to retrieve it.

**If a required path is missing, a database uses an external primary, or an accessory cannot produce a coordinated restore point:** report exactly what is unsupported. An embedded auth replica is not an independent primary to reconnect blindly. Require a tested capture and restore procedure for that configuration before marking the brain protected. An explicitly disabled service is different from missing data.

### Can we rebuild the job queue instead?

**Keep `brain-jobs.db` for now.** Rebuilding an embedding is safe; reconstructing a user's request from a placeholder is not. [Queued generation](../../shell/core/src/system/entity-generate-tool.ts) stores a stub in `brain.db` but puts the prompt and source IDs in the job. [Paperstage](../../plugins/paperstage-intake/src/outline.ts) keeps a job ID in runtime state and serves the finished outline from the job result. Dropping the queue can lose both accepted work and completed output. It also won't prevent replay: [quiz reports](../../plugins/quiz/src/report.ts) can be queued again from pending results and send mail.

A filesystem snapshot (§3) captures the queue at the same instant as every other store, so capture never waits for a quiet queue. Reconsider omission only when each job owner can rebuild the work or recover the accepted request, result and delivery evidence elsewhere. Prove that by restoring with an empty queue: no stranded placeholders, lost results, repeated charges or duplicate deliveries.

### An unfinished job still needs an upload → keep just its input

**Approved exception:** the encrypted recovery point may retain the input of an accepted, unfinished job until that point expires (at most 30 days from capture, 48 hours for 30-minute points). This does not extend the [live upload store](../../shell/plugins/src/service/upload-registry.ts)'s normal 24-hour and 200-item pruning policy. Do not archive the temporary upload directory, resurrect chat links or copy an earlier point's inputs forward automatically.

1. Select from the **captured** `brain-jobs.db`, not a later live query. Only `pending` or `processing` jobs whose contract requires the file qualify. Start with [note imports](../../entities/note/src/jobs/upload-import.ts) (`note:upload-import`, including PDF-to-note) and [image promotions](../../entities/image/src/jobs/promote-upload.ts) (`image:upload-promote`). Both queue an upload ID, not the bytes. A matching string in another payload, a conversation reference, a completed or failed job, or an already saved asset is not a reason to retain an upload.
2. Validate the job input with its owner schema, the upload ID and record, then capture just the bytes and metadata needed by the handler. Bind each input to its job and verify its size and digest. Read the bytes from the same snapshot as the queue (§3), so the upload writer and pruner cannot change them between selection and capture. If required bytes disappear, a link intervenes or the reference cannot be verified, reject the point without logging private details. Never broaden the selection to make a capture pass.
3. Restore privately for the corresponding job only. A job still needs reconciliation under §5. Never repopulate the shared store or reset the upload's lifetime. Remove recovered inputs when no longer required and apply known deletions before reuse. Test that the job can read its input after loss of the original, that an unrelated job and the old URL cannot, and that expiry removes the last unreferenced backup copy.

**Drill boundary:** a disposable selector using the real job contracts and upload registry recovered encrypted inputs after source deletion, limited reads to the selected jobs and refused reads at the simulated expiry. That is not storage deletion. The stopped CLI does not implement this exception or automatic expiry. Do not silently add temporary files to an indefinitely retained local archive.

## 2. Register runtime state → preserve what matters

1. Check the [runtime-state recovery inventory](../../shell/runtime-state/README.md) against the installed namespaces and their owning packages, schemas, sensitivity, retention and restore actions. Treat unrecognized stores as private and hold affected automation. The store validates JSON values; it does not automatically encrypt every value.
2. Back up the **whole database**. Keep permissions private. Use the existing purpose-bound `Sealer` for secret values before persistence, following `shell/plugins/src/internal/owner-setting.ts`. Check existing values and migrate any unsealed secrets through their owner, not a blanket rewrite. Keep secrets out of namespace names, keys, reports and logs.
3. Restore settings and cursors; validate sealed values only after the restored `BRAIN_ENCRYPTION_KEY` matches the manifest's key fingerprint. Hold approvals and external connections for revalidation. Reconcile publication receipts and spending limits before sending or spending. Expire dead process leases only after excluding the old writers.
4. Move genuinely disposable caches out only when their owner proves they can be rebuilt. Treat unknown namespaces as private and durable; preserve them and block affected automation until reviewed.

**If the key is missing, a value fails validation or a namespace is unreadable:** retain the original data, identify the affected component without printing values, and stop its activation. Never replace an unreadable grant with a default, reset a spending limit or discard a delivery receipt.

## 3. Capture → make one consistent local copy

**Available today:** the [local drill](../guides/self-hosting.md#rehearse-an-encrypted-local-restore) uses `brain backup --stopped` and `brain restore <snapshot-id>` on a stopped, standard local instance. Stop all writers and prevent automatic restarts. It checks domain and key fingerprints, not fleet enrollment. Keep this explicit maintenance path separate from scheduling. Keep recovery outside chat and the agent tool surface.

At `5d8255245c`, five local stop–backup–restart trials per size took a median **10.1 s** on a small brain and **12.7 s** with 1,000 extra notes and 70 MiB of Git history, from shutdown through a verified read, write and read-back. The backup commands took only **1.7 s** and **3.5 s** respectively. Restart dominated even without uploads. These are disposable development fixtures, not fleet timings.

### Snapshot capture → one instant without pausing writers

1. Keep every required path of a brain in **one btrfs subvolume**: databases, content directory, upload store and instance files. A read-only snapshot of one subvolume is atomic; snapshots of separate subvolumes are not one instant. Exclude concurrent capture, deploy, migration and restore, **not** normal users or workers. Check identity, keys and disk headroom: a snapshot shares blocks with the live brain only until writes diverge.
2. Take a read-only snapshot and record its time as the capture time. The snapshot is crash-consistent: every store is as it would be after a power loss at that instant. Writers are never paused, locked or asked to cooperate.
3. Make a private writable copy of the snapshot outside every path the running brain and its Git broker can reach.
4. Recover the copy as after a crash. SQLite replays committed WAL data on open and needs nothing more. Git does not flush to disk by default, so a crash can leave lock files, zero-length loose objects and an index that references them. Delete the lock files under `.git` and the zero-length objects; if `git fsck --full` still fails, rebuild the index with `git read-tree HEAD`. Working-tree files are untouched, so uncommitted edits survive as unstaged changes. If `fsck` still fails, a commit references a lost object: reject the point.
5. Retire the copied source process leases on the private copy, then run the existing stopped backup against it. It verifies database integrity, asset bytes, files and Git history, and writes a versioned Zod manifest with one capture ID, brain ID, capture time, software and schema versions, fingerprints of the backup recovery key and `BRAIN_ENCRYPTION_KEY` (never the keys), component list, sizes and hashes. Record omissions and rebuild instructions explicitly.
6. Delete the private copy and the snapshot once the encrypted point is staged for upload (§4).

**If a step fails:** publish nothing, delete the private copy and the snapshot, retain the previous verified point under normal expiry and alert. Retry with bounded backoff from a fresh snapshot; never splice components from different snapshots. Block a deployment that requires a missing backup, not live traffic. Never let a failed backup silently age past the recovery objective. A snapshot is one instant, not a workflow boundary: §5 still reconciles work that was in flight.

### Snapshot trial → sustained writes, no pauses

At `53e255a507`, a disposable `core` + `web` brain ran on a loop-mounted btrfs volume, with the whole instance in one subvolume and a local bare remote. Twelve rounds each paired a control with a capture run. Every run created and read back notes at 12 per second for 20 seconds; capture runs took a read-only snapshot every second.

- All 240 snapshots succeeded, in a median of **11 ms** (max 43 ms). No create failed during a capture run; the one failed create came from a control.
- In rounds 1–6, the 95th percentile create time was 54–98 ms with snapshots and 55–90 ms without. Rounds 7–12 slowed in both arms alike as the export backlog grew, from the acknowledgement defect below.
- Every snapshot verified and held every write acknowledged before it. In rounds 1–3, about 5,000 comparisons of exported Markdown against database entities matched exactly.
- Killing the brain mid-write left nine distinct Git crash states: lock files, and zero-length objects referenced only by the index. Step 4 repaired all nine. SQLite needed no repair.

Sustained writes also exposed four brain defects, independent of snapshots. Export acknowledgement exceeded SQLite's expression depth once more than about 1,000 intents were pending (#1649). A delete during an export pass failed the whole pass, and a steady stream of writes was reported as exports that "did not settle" (#1667). A brain whose content directory was empty, on its own mount or inside another repository failed to start (#1668).

### Change-tracking prototype → why snapshots replaced it

An earlier prototype captured online by pinning SQLite read transactions and staging the checkout while tracking file changes (`c18284b5e9`, `8b59571baf`). At four creates per second it produced every point. At about 12 per second, one burst produced only 4 of 12 points, because most attempts saw an active writer. Staging ahead and waking on writer completion raised that to 19/20 and 20/20, but only by instrumenting Markdown writes and Git broker operations; uninstrumented writers could not be proven safe. A snapshot needs neither writer cooperation nor change tracking.

One finding carries over. Every point copied two source process leases, and even after expiry the default `brain assets verify` refused the restored database. Removing just those expired brain leases on a private copy, after isolating the source, let verification pass without changing pending exports. Step 5 does this for captures and §5 for restores; do not weaken live holder checks or clear job attempts.

**Proof before scheduling:** repeat the trial on a fleet host with a representative brain and Git history. Add checkpoint pressure (a large WAL lengthens recovery), overlapping processes, low disk space and a crash during capture. Compare request errors and tail latency with a no-backup control against an agreed latency budget. Restore each test point and check cross-store ordering and writes acknowledged by the capture time. Mark Matrix unsupported until the homeserver's own backup is coordinated with the brain's point.

### Fleet hosts → one btrfs subvolume per brain

The fleet provisioner does not establish a snapshot-capable filesystem, and [Hetzner](https://docs.hetzner.com/cloud/servers/backups-snapshots/faq/) does not guarantee consistency for running servers and excludes attached volumes. Provision btrfs, for example on an attached volume, and place every durable host path that `shared/deploy-support/src/kamal-deploy.yml` mounts in one subvolume; `/opt/brain-models` and `/opt/brain-dist` are rebuilt and stay outside. Move an existing brain onto the new layout with a stopped backup and restore. A self-hosted brain without btrfs keeps the stopped backup.

## 4. Upload → prove the copy survives server loss

1. Use a maintained encrypted, incremental backup tool against a private R2 repository per brain. Test repository isolation, retention and restores before selecting the tool. Encrypt content and manifest before upload. Keep the backup recovery key and `BRAIN_ENCRYPTION_KEY` recoverable without the server or the bucket. Fleet brains keep both in the brain's age-encrypted `users/<handle>.secrets.yaml.age` in the fleet repository, where `secrets:ensure-keys` already keeps `BRAIN_ENCRYPTION_KEY`. The operator holds the age identity outside GitHub, because GitHub Actions secrets cannot be read back. Self-hosted operators keep both keys in their password manager, for example Bitwarden through `brain secrets:push --push-to bitwarden`. Key rotation is out of scope: `BRAIN_ENCRYPTION_KEY` is a single key without an ID, so a rotated key cannot open sealed values in older snapshots. Adding key IDs is a separate prerequisite for rotation.
2. Limit each uploader to its own brain. Separate restore and pruning authority. Protect retained generations from overwrite or deletion by a compromised source host. If the backend cannot enforce that with scoped credentials, use an isolated copy or retention controls and test deletion refusal.
3. Upload immutable data first. Verify the remote objects and authenticated manifest from an independent reader, then publish the completed snapshot ID. A restore must be able to discover and verify it without a local index. Distinguish **uploaded**, **verified** and **restore tested**.
4. Capture nightly and before deployment. Keep up to 30 daily off-server recovery points. Expire each point no later than 30 days after capture, including predeploy copies uploaded off-server. Once slice 4 proves uninterrupted coverage at the higher frequency, add 30-minute points retained for 48 hours. Preserve every chunk referenced by a retained point. If the last verified point approaches expiry without a replacement, alert the operator and retry capture before the deadline. If it expires, report the brain as unprotected.
5. Monitor from outside the brain. Alert on failed verification, missing coverage, failed drills or a latest verified **capture time** older than the schedule allows (26 hours for nightly captures), including when the server stops reporting. Record request failures and latency, capture retries by cause, WAL growth, upload lag, bytes changed, stored bytes, request costs and recovery time without logging content. Stagger fleet runs.

**If upload fails:** keep the last verified point until its normal expiry, retry boundedly from staging and alert. A local snapshot is not off-server protection. Do not weaken the existing deploy gate. Litestream is an optional later experiment for shorter loss windows: test libSQL/WAL compatibility and restore across files first. Independent streams alone cannot establish a whole-brain recovery point.

### A file is deleted → distinguish expiry from erasure

The 30-day limit applies to **recovery points**, not the age of their contents. A file deleted today may still exist in a Git commit included in every future backup. Local rollback snapshots and external clones also have separate lifetimes.

For material that requires erasure, check the owning service’s retention rules and [Git history purge policy](../directory-sync-git.md#purging-deleted-files-from-history). Verify that a fresh capture no longer includes the material, then track expiry of the last affected point and removal of unreferenced data. If a retained copy still contains it, report that limitation. Apply known deletions before reopening a restored brain (§5).

### A fleet brain is offboarded → retain recovery without retaining access

1. Before destructive cleanup in `packages/brains-ops/src/user-offboard.ts`, stop writes and verify a final off-server capture. Record its expiry and the immutable brain ID. The current cleanup deletes both the server and `users/<handle>.secrets.yaml.age`.
2. Copy only the backup recovery key and `BRAIN_ENCRYPTION_KEY` to an operator-only recovery vault outside the fleet repository and bucket. Verify both against the manifest and open a sealed test value without the live secrets file. If capture or key recovery fails, block destructive cleanup and alert. Keep the retired brain isolated.
3. Revoke live access, stop scheduled uploads and remove the active deployment secrets. Until the last point expires, require explicit operator approval for an isolated restore. A reused handle confers no access to the retired brain.
4. At expiry, remove the retired brain’s remaining backup objects and vault entry. Verify cleanup and record the outcome without secrets. Retry and alert on failure. Removing a secrets file from the current Git tree does not erase historical revisions; do not rely on that deletion to make old backups unreadable.

## 5. Lose the server → restore without repeating actions

1. An operator selects a verified brain ID and snapshot ID, reviews its age and explicitly confirms the destination. For a replacement, isolate the old host and revoke its ability to serve, write and contact providers. Enroll the new host using [current deployment trust](./deploy-host-identity.md), not backed-up SSH or DNS authority.
2. Restore into an empty, isolated destination with traffic, workers, Git transfers, external calls and automatic startup disabled. Verify manifest authenticity, brain ID, paths, sizes, hashes, keys and software version before installing anything. Reject escaping paths and unexpected links. Restore matching software first; upgrades are separate.
3. After positively excluding the old writers, identify and retire only copied source process leases on the private replacement. If ownership is uncertain, keep the hold. Verify the offline asset check works without overriding lease checks. Inspect the databases and content before normal startup imports. Verify sign-in with the intended relying-party identity, visibility, recent notes, attachments, conversation history, sealed settings and local Git changes. Compare pending exports with the restored files before either side overwrites the other.
4. Check changes since capture. Invalidate stale sessions and outstanding access tokens where possible. Reconcile account suspensions, revoked grants, deleted content and disconnected integrations against current trusted records. If evidence is missing, require operator review or fresh authorization before granting access. Restoring an old backup is not permission to restore old trust.
5. Before enabling workers or schedulers, review both restored jobs and work that plugins can requeue from other records. Preserve results and match requests to placeholders. A missing job, old worker session or expired lease is not permission to retry. Rebuild safe derived outputs such as embeddings. For paid work, publishing, mail and other external actions, compare job IDs and receipts with provider evidence. Record confirmed successes without repeating them. Hold uncertain work for individual review, including jobs that looked pending at capture time. Check authority, cursors and budgets before reconnecting integrations.
6. After explicit approval, switch traffic to the replacement, enable authorized transfers and workers in stages, then verify health and take a new off-server backup. Record the recovery point, elapsed downtime, lost-edit window and unresolved items.

**If any check fails:** keep the replacement isolated. Preserve the source backup and diagnostic evidence. Retry in a fresh directory or choose an earlier verified point with approval. Never run two active copies. After the replacement has accepted writes, switching back requires reconciliation, not just a DNS change.

## Delivery and proof

Use a worktree, one PR and changeset per feature, tests first. Define Zod contracts before implementation. Reuse `shared/deploy-support` for capture and verification, `packages/brain-cli` for operator commands and `packages/brains-ops` for fleet scheduling, monitoring and drills. Inject clocks, writer controls, key access, process and storage clients. Use real temporary databases and Git repositories; fake external providers, not internal modules.

| Slice                           | Proof before proceeding                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Walking skeleton             | Stop a disposable brain with no Git remote. Capture, encrypt and restore to a fresh directory with the original unavailable. Verify a note, asset, passkey, conversation, sealed setting, pending job and rebuilt search. Reject the wrong brain, missing key and corrupted copy.                                                                                                                                                                                    |
| 2. Consistency and safe restart | Provision one btrfs subvolume per brain on a fleet host. Capture from a snapshot under load with Git crash recovery and lease retirement (§3); record the embedding model identity in the manifest. Prove safe failure on an unrecoverable snapshot. Restore accepted requests and finished results. Exercise pending exports, interrupted deliveries, expired leases and revoked access. Prove no duplicate delivery. Document unsupported writers and accessories. |
| 3. Off-server recovery          | Restore a smoke brain from R2 onto a newly enrolled server with no original disk, content repository or local backup index. Recover both keys from the fleet secrets file with the operator's age identity. Test interrupted uploads, compromised uploader permissions, pruning, and a missing or wrong key.                                                                                                                                                         |
| 4. Scheduled protection         | Run unattended nightly captures, exercise external alerts and repeat a clean-server drill monthly and after format changes. Measure coverage, latency, recovery time and cost; require the same uninterrupted service at 30-minute intervals. Verify that snapshot expiry alone leaves Git history intact. Rehearse offboarding: block cleanup on a bad key, restore without the live secrets file, then verify expiry and cleanup.                                  |

Run targeted tests, full applicable hooks and CI before merge. Update deployment and self-hosting guides, generated deployment copies and `bun run docs:check` as each flow ships.

**Fleet release gate:** do not remove an existing off-server content copy or default new fleet brains to local-only Git until a representative recovery drill passes without that repository. This plan changes no Git provisioning policy.
