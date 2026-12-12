# Plan: Shell reliability and maintainability

## Status

**In progress.** Changes 1–3 merged in #1413. Changes 4 and 5 are implemented together in #1415. The remaining work is to review the two open extractions in change 6. No public API redesign or new workspace is proposed.

## What must be true

- A successful batch accounts for every requested operation. Its status cannot move from terminal back to processing.
- For batches created by the upgraded code, a second process or a restarted brain can read the same batch status from the queue database. Progress reporting does not reread every child on every completion.
- An app owns at most one shell. Failed construction leaves no subscriptions behind. Shutdown attempts every release and waits for admitted work before closing its dependencies.

Keep the existing web/worker split, Promise-based plugin APIs, Zod contracts and private Effect scopes. Keep directory-sync policy in its plugin, not the queue. Preserve plugin registration and shutdown order.

## Delivery order

Start with change 1. Changes 2 and 3 can proceed independently of the queue migration. Ship each fix with its regression tests; do not wait for the refactors. Changes 4 and 5 belong together for rollout. Review the need for change 6 after the fixes land.

### 1. Stop premature batch completion

**Owner:** `shell/job-queue/src/batch-job-manager.ts`.

A status read used to start with one child ID, await its result, then count the IDs again. If a second ID arrived during the wait, the batch could report `completed` with one of two operations complete and memoize `terminalAt`.

- [x] Snapshot the admitted IDs before the first await. Use the same snapshot for reads, counts, missing-job diagnostics and current operation. Count unobserved operations as active.
- [x] In `batch-job-manager.test.ts`, block the first status read, admit child two, then resolve child one as completed. Verify the result is still processing, `terminalAt` is unset and cleanup retains the batch. Complete child two and verify terminal status.

**Exit:** A polling caller cannot observe success before the final child settles. This fix needs no schema change.

### 2. Give startup one owner

**Owners:** `shell/app/src/app.ts`, `shell/core/src/initialization/service-factory.ts` and `shell/core/src/peer-event-relay.ts`.

- [x] Have matching `App.initialize()` calls join one initialization, including migration, shell construction and CLI registration. Reject conflicting modes or roles. A stop during migration must prevent construction; a stop during boot must join teardown without waiting on itself.
- [x] Attach relay cleanup to the shell lifecycle immediately upon acquisition. Roll back subscriptions already attached if relay setup itself throws.
- [x] Gate migration in the app tests and race two callers with and without `stop()`. Assert one migration, at most one shell and one shutdown per constructed shell. Force construction failure after attaching a peer channel; reuse the bus and verify neither inbound nor outbound delivery remains.

**Exit:** Startup failures reach all joined callers and no shell or relay is orphaned.

### 3. Drain work and attempt every release

**Owners:** `shell/plugins/src/{service,interface}`, `shell/core/src/projection-runtime.ts`, `projection-wave-scheduler.ts`, `initialization/shellBootloader.ts` and `shell-shutdown.ts`.

- [x] Run service and interface cleanup callbacks in reverse order even when one rejects or throws. Preserve a single failure; report multiple failures together after all releases. Test the site-builder ordering: a failed workspace unregister must not skip rebuild disposal or build cancellation.
- [x] Make projection disposal joinable. Close admission, cancel timers, drain admitted sweeps, wakeups and queued scheduler operations, then unregister the handler. Prevent a finishing operation from scheduling another timer. Use an awaited runtime finalizer rather than the synchronous subscription list. Drain claimed jobs before removing their dependencies; keep plugin completion listeners and databases available through the drain.
- [x] Audit deferred startup-content settlement under the same shutdown rule. Stop listening for a pending import on close; drain settlement already started without waiting indefinitely for an event that may never arrive.
- [x] Gate reconciliation and delayed wakeups in tests. Request shutdown twice, verify both calls wait, release the gates and assert no reads, enqueues or timers after close. Exercise boot rollback as well as normal shutdown.

**Exit:** Every registered cleanup runs exactly once, and no admitted scheduler work outlives the services it uses.

### 4. Persist explicit batch membership

**Owners:** `shell/job-queue` schema, migrations, repository and batch manager; `shell/core/src/jobs-namespace.ts`; `plugins/directory-sync` integration tests.

The queue already indexes `rootJobId`, but a root also groups descendant jobs and content-generation work. Counting all rows under a root cannot tell whether admission finished or which jobs were requested directly.

- [x] Add `job_batches` for the batch ID, expected operation count, admission state, source, routing metadata and timestamps. Store ordered membership in `job_batch_members`, keyed by batch ID and operation index. Several slots can reference the same job ID. Leave `job_queue` columns and payloads unchanged.
- [x] Persist the batch before enqueue. Record each membership atomically with enqueue or deduplication. Seal admission with the final slot. Renew a 60-second admission lease every 20 seconds. On failure or expiry, fence late writes, fail unfilled slots and keep admitted jobs observable. Cover both `enqueueBatch` and `registerBatch`.
- [x] Read status and active batches from durable state. Keep existing response shapes and error visibility. Coordinate retention with queue cleanup so active batches never lose a child and terminal summaries remain available for the retention window.
- [x] Use two queue clients against one temporary SQLite database. Enqueue in one, read in the other, close and reopen, then complete or fail work. Test interrupted admission, duplicate job IDs, unrelated descendants, missing children and retention. Verify directory-sync reconciliation no longer marks a live batch created by the upgraded code missing after restart.
- [x] Test the additive migration on empty and populated queues. Pending and processing jobs must not block boot. Verify that their rows and leases are unchanged and that the jobs can still finish. Reopen with the old code to check rollback.

**Upgrade:** Before migration, `BatchJobManager.createFresh` tracked membership in process memory. A batch started by the old code loses that tracking on restart, just as it does today. Its jobs still run. Do not infer membership from `rootJobId`. For an unrecoverable pre-upgrade batch, directory-sync keeps its existing failure: “The active sync batch could not be recovered after restart”.

**Rollback:** Roll back the code and leave the new tables in place. The old version ignores them, reads the same `job_queue` rows and tracks its own batches in memory. Existing worker version rules still apply: older workers cannot claim jobs queued by a newer version.

**Exit:** Existing jobs do not block an upgrade. For batches started by the new code, a restarted web process sees the same totals, errors and terminal state as the producer without relying on its memory.

### 5. Bound progress-reporting cost

**Owners:** `shell/job-queue/src/job-progress-monitor.ts`, `batch-store.ts` and `job-queue-repository.ts`.

The review probe counted 10,100 `getStatus` calls for 100 child completions. Replacing those calls with a full batch scan per child would still repeat the work.

- [x] Use the job snapshot already available to durable polling. Coalesce progress reads by affected batch per page. Update durable counts only on a member’s first terminal transition. Read ordered errors on explicit status requests and on the page containing the settling job, not on every progress update.
- [x] Ensure retries, duplicate notifications and stale attempts cannot double-count. Check silent jobs, routing metadata and terminal delivery in both combined and split modes.
- [x] Measure 10, 100 and 1,000 child runs in `batch-progress-cost.test.ts`. Combined mode read 10, 100 and 1,000 headers respectively. A durable reader catching up on the same terminal batch used 1, 1 and 10 batch queries respectively and returned one terminal summary per run. Neither mode called `getStatus`. Check indexed query plans and compare final counts with a direct recount, not a wall-clock threshold.

**Exit:** No per-child fan-out of status reads, and progress agrees with durable status after restart.

### 6. Simplify internals in separate, behavior-preserving changes

- [x] Share cleanup between the service and interface adapters in `shell/plugins/src/internal/plugin-cleanup.ts`.
- [ ] Extract runtime bindings from `declarative-service-plugin.ts`. Keep registration order and public declarations unchanged.
- [ ] Separate mutation planning, transactional writes and post-commit effects in `shell/entity-service/src/entity-mutations.ts`. Characterize rollback, event ordering and projection wakeups before moving code.

**Exit:** Each extraction has a focused test boundary and passes the existing integration tests. File length alone is not a reason to split a module.

## Validation and completion

Use deterministic gates rather than sleeps for races. Run the relevant test files first, then `bun run test`, `bun run typecheck` and `bun run lint` in changed workspaces. Run `bun run arch:check` for import changes after verifying workspace links and installed dependencies. For cross-package changes, exercise both role profiles against shared storage; a mock queue alone is not a restart test.

The architecture overview records durable batch semantics and shutdown order. Remove this plan and its roadmap entry once the remaining decisions and validation are complete.
