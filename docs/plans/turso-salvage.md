# Plan: Salvage the Turso branch onto libSQL

Last updated: 2026-12-05

## Status

`work/turso-migration` is frozen and is not the `0.3` release vehicle. `0.3` stays on
libSQL. This plan carries the engine-independent parts of that branch onto `main` as
small PRs, one at a time. Phases 1–3 are built (#471, #472, #473) and Phase 7 partly;
Phases 4, 5, 6 and 8 are open.

## Decisions

- **Turso is dropped for `0.3`.** Its driver, database/browser sync, was rejected in
  favour of Git-only sync on 2026-08-09. MVCC is parked. Turso has no FTS5, so the branch
  replaced full-text search with an exact-phrase scan. Its native work runs on the
  calling thread, as libSQL's local client does, so the engine brings no event-loop
  gain. Every instance would still need an offline import, restore and soak. Turso is
  revisited only on a concrete need (measured write contention, or libSQL end of
  support), as an engine swap against a mature release.
- **Assets live in `brain.db`.** Bytes
  stay in `brain.db` as staged chunk rows, published atomically with their entity
  reference, on the application thread. Git sync is optional, so the entity database
  must be a complete, portable copy of an instance on its own.
- **The auth embedded replica stays** as the remote backup/PITR path for auth.
- **No off-thread persistence.** The owner/worker transport, SQL workers and file actors
  are not carried over; staged chunk commits bound asset stalls without them.
- **The job queue stays a separate database.** The outbox journals job intents in the
  entity database and relays them into the job queue; it does not merge the files.

## Phases

Each phase is one PR against current `main`, tests first. Branch commits are reference
material; most are rebuilt rather than cherry-picked, because they assume the Turso
adapter or owner transport.

1. **Fail fast on SQLite lock contention.** Built: every app-thread connection sets
   `busy_timeout = 0` and retries contention asynchronously (`shared/db/src/sqlite.ts`).
2. **Drop the unused libSQL vector index.** Built.
3. **Bounded job-queue cursor reads.** Built.
4. **Fold embeddings into `brain.db`** (`4aeab88c70`). One-time migration copies rows from
   `embeddings.db` via `ATTACH`; rows that cannot be copied are re-queued, since
   embeddings are derived. Removes the second file, its WAL and the cross-database join.
5. **Entity/job outbox** (`4f984ab51d`). Entity mutations journal embedding-job intents in
   the same transaction; an idempotent relay enqueues them into the job queue. Undecided:
   `embedding-index-coordinator.ts` lets the startup backfill catch a lost enqueue and
   treats the separate queue database as the reason not to add an outbox.
6. **Durable bulk coordination capability** (`d6662a14f4`). `context.entityCoordination`
   replaces `source`/`operationId` in plugin code and job payloads. Drop its RPC call
   parsing. `context.bulkMutations` exists, but directory-sync job payloads still carry
   `operationId`.
7. **Offline backup and restore.** The predeploy backup snapshots the databases with
   `VACUUM INTO`, captures the content checkout's Git state and prints its asset
   verification (#989). What remains is a restore runbook adapted from the branch's
   `docs/turso-backup-restore.md`: fence writers, ship the snapshot off-host and restore
   into an isolated destination.

8. **Small independent fixes.** Settle durable exports before startup import
   (`9a32c1c49a`). The buffered URL downloader removal (`1fb4acae9d`) is reference
   material, not currently independent: `fetchAsBase64DataUrl` still has a caller in
   `shared/image/src/lib/image-utils.ts`. Remove it only after that caller is migrated
   by the asset work and a fresh caller audit confirms it is unused.

## Left on the frozen branch

- Turso adapter, engine flag, Turso FTS and the portable exact-phrase search, including
  its `search_text` backfill and empty-query fix.
- Web-as-owner topology, worker routing, owner RPC transport and single-owner shutdown.
- The `0.2` → `0.3` offline importer and Turso recovery rehearsal.
- Off-thread persistence, SQL/network workers, native file actors and every caller
  rewrite built on them (chat, email, media, documents, site, AT Protocol, LinkedIn,
  directory-sync).
- Owner write admissions for generation and contact intake, and the CLI runtime-chunk
  and source-map changes that were uncommitted on the branch.

## Completion

Delete this plan when phases 1–8 have landed. Then remove the `turso-migration` worktree
and delete `work/turso-migration`.
