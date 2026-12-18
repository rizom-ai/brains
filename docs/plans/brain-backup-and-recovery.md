# Back up and recover a whole brain

## Status

**Approved for the local recovery drill.** Off-server protection and the fleet release gate remain open. If the server and its disks disappear, an operator can restore the same brain on a clean server without a Git remote or help from the old machine. The operator selects **one recovery point**, not a timestamp for each database.

Keep the existing SQLite/libSQL files. Treat `runtime-state.db` as durable, private state. Git remains optional content sync. No database consolidation, engine change or fleet repository migration is required.

**Routine backups must not interrupt service.** Users keep reading and writing. A backup that cannot establish a consistent point yields and retries; it never restarts the brain, switches it to read-only or silently falls back to a stopped backup. The online design in §3 still needs proof.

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

Rebuild `embeddings.db` from entities using the recorded model identity, as supported by `shell/entity-service/src/embedding-index-coordinator.ts`. Exclude reproducible builds, downloaded models, caches, sockets and prior backups. Keep the existing predeploy embedding capture until the rebuild drill passes. Retain the matching software artifact or a verified way to retrieve it.

**If a required path is missing, a database uses an external primary, or an accessory cannot produce a coordinated restore point:** report exactly what is unsupported. An embedded auth replica is not an independent primary to reconnect blindly. Require a tested capture and restore procedure for that configuration before marking the brain protected. An explicitly disabled service is different from missing data.

### Can we rebuild the job queue instead?

**Keep `brain-jobs.db` for now.** Rebuilding an embedding is safe; reconstructing a user's request from a placeholder is not. [Queued generation](../../shell/core/src/system/entity-generate-tool.ts) stores a stub in `brain.db` but puts the prompt and source IDs in the job. [Paperstage](../../plugins/paperstage-intake/src/outline.ts) keeps a job ID in runtime state and serves the finished outline from the job result. Dropping the queue can lose both accepted work and completed output. It also won't prevent replay: [quiz reports](../../plugins/quiz/src/report.ts) can be queued again from pending results and send mail.

Instead of requiring a quiet queue, try taking its read snapshot first (§3). That sets the capture instant, so later heartbeats need not invalidate it. Reconsider omission only when each job owner can rebuild the work or recover the accepted request, result and delivery evidence elsewhere. Prove that by restoring with an empty queue: no stranded placeholders, lost results, repeated charges or duplicate deliveries.

## 2. Register runtime state → preserve what matters

1. Check the [runtime-state recovery inventory](../../shell/runtime-state/README.md) against the installed namespaces and their owning packages, schemas, sensitivity, retention and restore actions. Treat unrecognized stores as private and hold affected automation. The store validates JSON values; it does not automatically encrypt every value.
2. Back up the **whole database**. Keep permissions private. Use the existing purpose-bound `Sealer` for secret values before persistence, following `shell/plugins/src/internal/owner-setting.ts`. Check existing values and migrate any unsealed secrets through their owner, not a blanket rewrite. Keep secrets out of namespace names, keys, reports and logs.
3. Restore settings and cursors; validate sealed values only after the restored `BRAIN_ENCRYPTION_KEY` matches the manifest's key fingerprint. Hold approvals and external connections for revalidation. Reconcile publication receipts and spending limits before sending or spending. Expire dead process leases only after excluding the old writers.
4. Move genuinely disposable caches out only when their owner proves they can be rebuilt. Treat unknown namespaces as private and durable; preserve them and block affected automation until reviewed.

**If the key is missing, a value fails validation or a namespace is unreadable:** retain the original data, identify the affected component without printing values, and stop its activation. Never replace an unreadable grant with a default, reset a spending limit or discard a delivery receipt.

## 3. Capture → make one consistent local copy

**Available today:** the [local drill](../guides/self-hosting.md#rehearse-an-encrypted-local-restore) uses `brain backup --stopped` and `brain restore <snapshot-id>` on a stopped, standard local instance. Stop all writers and prevent automatic restarts. It checks domain and key fingerprints, not fleet enrollment. Keep this explicit maintenance path separate from scheduling. Keep recovery outside chat and the agent tool surface.

At `5d8255245c`, five local stop–backup–restart trials per size took a median **10.1 s** on a small brain and **12.7 s** with 1,000 extra notes and 70 MiB of Git history, from shutdown through a verified read, write and read-back. The backup commands took only **1.7 s** and **3.5 s** respectively. Restart dominated even without uploads. These are disposable development fixtures, not fleet timings.

### Proposed online capture → retry the backup, not the user's edit

1. Exclude concurrent capture, deploy, migration and restore, **not** normal users or workers. Check identity, keys, disk headroom, database paths and actual [WAL mode](https://www.sqlite.org/wal.html). Stage privately outside the inventory. Never take database write locks to line up the copies.
2. Stage content, configuration and local Git state. Require evidence covering every writer that the staged versions coexist at the database capture point. Test a change counter around file and broker operations: reject an active operation, a changed counter or an interrupted update. Cover dirty files, deletes, renames, index, refs and history. A clean Git status or a quiet watcher is not proof. If external writers or accessories cannot participate, mark that configuration unsupported.
3. On separate read-only connections, sample [`data_version`](https://www.sqlite.org/pragma.html#pragma_data_version) for every database **except the queue**. Then pin `brain-jobs.db` first: begin a read transaction and force a read. Record that instant as the capture time. Pin the other databases and compare each version with its earlier sample on the same connection. Reject any mismatch. Prove that all views and the staged files were valid at that first read. A real instant can still fall between steps of a workflow; reconcile it in §5.
4. Copy from those exact read transactions, including committed WAL data. Do not reopen the paths for fresh sequential copies or copy live `.db` files alone. Bound memory, reader lifetime and WAL growth: readers can delay checkpoints. Release readers as soon as staging is independent of the live instance, before verification, encryption or upload.
5. Verify database integrity, referenced asset bytes, files, Git history and required components. Create a versioned Zod manifest with one capture ID, brain ID, capture time, software and schema versions, fingerprints of the backup recovery key and `BRAIN_ENCRYPTION_KEY` (never the keys), component list, sizes and hashes. Record omissions and rebuild instructions explicitly.

**If evidence changes or is ambiguous:** discard the attempt, release readers and retry with bounded backoff. Never splice components from different attempts. On exhaustion, resource pressure, a crash or failed validation, publish nothing, clean up private staging safely, retain the previous verified point under normal expiry and alert. Block a deployment that requires a missing backup, not live traffic. Never let a failed backup silently age past the recovery objective.

**Evidence so far:** in a two-process experiment with five synthetic WAL databases, all 50 queue-only writes after the first read succeeded without invalidating the pinned queue copy. All 50 attempts that also changed a second database before its read were rejected. This did not prove whole-brain capture.

**Proof before scheduling:** repeat with real schemas, sustained writes, worker heartbeats, checkpoint pressure, overlapping processes, exports, Git changes and injected crashes. Compare request errors and tail latency with a no-backup control against an agreed latency budget. Require no backup-induced refusals or timeouts and no missed coverage under load. Restore each test point and check cross-store ordering and writes acknowledged by the capture instant, not just individual integrity checks.

The fleet provisioner does not establish a snapshot-capable filesystem. [Hetzner](https://docs.hetzner.com/cloud/servers/backups-snapshots/faq/) does not guarantee consistency for running servers and excludes attached volumes. A verified atomic filesystem snapshot covering all required paths could substitute for steps 2–4 on a suitable host; it still needs workflow reconciliation and an independent off-server copy.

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
3. Inspect the databases and content before normal startup imports. Verify sign-in with the intended relying-party identity, visibility, recent notes, attachments, conversation history, sealed settings and local Git changes. Compare pending exports with the restored files before either side overwrites the other.
4. Check changes since capture. Invalidate stale sessions and outstanding access tokens where possible. Reconcile account suspensions, revoked grants, deleted content and disconnected integrations against current trusted records. If evidence is missing, require operator review or fresh authorization before granting access. Restoring an old backup is not permission to restore old trust.
5. Before enabling workers or schedulers, review both restored jobs and work that plugins can requeue from other records. Preserve results and match requests to placeholders. A missing job, old worker session or expired lease is not permission to retry. Rebuild safe derived outputs such as embeddings. For paid work, publishing, mail and other external actions, compare job IDs and receipts with provider evidence. Record confirmed successes without repeating them. Hold uncertain work for individual review, including jobs that looked pending at capture time. Check authority, cursors and budgets before reconnecting integrations.
6. After explicit approval, switch traffic to the replacement, enable authorized transfers and workers in stages, then verify health and take a new off-server backup. Record the recovery point, elapsed downtime, lost-edit window and unresolved items.

**If any check fails:** keep the replacement isolated. Preserve the source backup and diagnostic evidence. Retry in a fresh directory or choose an earlier verified point with approval. Never run two active copies. After the replacement has accepted writes, switching back requires reconciliation, not just a DNS change.

## Delivery and proof

Use a worktree, one PR and changeset per feature, tests first. Define Zod contracts before implementation. Reuse `shared/deploy-support` for capture and verification, `packages/brain-cli` for operator commands and `packages/brains-ops` for fleet scheduling, monitoring and drills. Inject clocks, writer controls, key access, process and storage clients. Use real temporary databases and Git repositories; fake external providers, not internal modules.

| Slice                           | Proof before proceeding                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Walking skeleton             | Stop a disposable brain with no Git remote. Capture, encrypt and restore to a fresh directory with the original unavailable. Verify a note, asset, passkey, conversation, sealed setting, pending job and rebuilt search. Reject the wrong brain, missing key and corrupted copy.                                                                                                                                                   |
| 2. Consistency and safe restart | Prove uninterrupted capture under load (§3) and safe failure on a mixed point. Restore accepted requests and finished results. Exercise pending exports, interrupted deliveries, expired leases and revoked access. Prove no duplicate delivery. Document unsupported writers and accessories.                                                                                                                                      |
| 3. Off-server recovery          | Restore a smoke brain from R2 onto a newly enrolled server with no original disk, content repository or local backup index. Recover both keys from the fleet secrets file with the operator's age identity. Test interrupted uploads, compromised uploader permissions, pruning, and a missing or wrong key.                                                                                                                        |
| 4. Scheduled protection         | Run unattended nightly captures, exercise external alerts and repeat a clean-server drill monthly and after format changes. Measure coverage, latency, recovery time and cost; require the same uninterrupted service at 30-minute intervals. Verify that snapshot expiry alone leaves Git history intact. Rehearse offboarding: block cleanup on a bad key, restore without the live secrets file, then verify expiry and cleanup. |

Run targeted tests, full applicable hooks and CI before merge. Update deployment and self-hosting guides, generated deployment copies and `bun run docs:check` as each flow ships.

**Fleet release gate:** do not remove an existing off-server content copy or default new fleet brains to local-only Git until a representative recovery drill passes without that repository. This plan changes no Git provisioning policy.
