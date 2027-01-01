# @brains/job-queue

Background job processing system with progress tracking for Brain applications.

## Overview

This package provides persistent background job queueing, handler registration,
worker execution, retries, progress events, and durable batch tracking.

## Features

- Background job processing
- Handler-based job validation and execution
- Progress reporting through `JobProgressMonitor`
- Batch job management
- Job priorities, delays, retries, and deduplication
- Fenced processing attempts with renewable leases
- Persisted worker-session liveness and startup recovery
- Per-handler execution deadlines and cancellation signals
- SQLite/libSQL persistence
- Worker concurrency controls

## Usage

```typescript
import { JobQueueService, JobQueueWorker } from "@brains/job-queue";
import { Logger, z } from "@brains/utils";

const embedJobSchema = z.object({ entityId: z.string() });

const logger = Logger.getInstance();
const jobQueue = JobQueueService.createFresh(
  { url: "file:job-queue.db" },
  logger,
);

jobQueue.registerHandler("entity:embed", {
  validateAndParse(data) {
    const result = embedJobSchema.safeParse(data);
    return result.success ? result.data : null;
  },

  executionTimeoutMs: 60_000,

  async process(data, jobId, progress, signal) {
    signal.throwIfAborted();
    await progress.report({ progress: 50, total: 100, message: "Embedding" });
    return { success: true, jobId, entityId: data.entityId };
  },
});

const jobId = await jobQueue.enqueue({
  type: "entity:embed",
  data: { entityId: "123" },
  options: {
    source: "example",
    priority: 1,
    metadata: { operationType: "data_processing" },
  },
});
```

## Configuration

Every processing attempt receives a unique fencing token, worker-session owner,
and renewable lease. Completion, failure, progress, and heartbeat writes only
apply while that token still owns the job.

Workers run as a stable slot (`workerSlotId`) and start a fresh session on
every start. Each session holds its own slot, `<slot>@<version>#<session>`, so
a worker starting beside another one, such as the new container of a redeploy,
supersedes nothing: the older session keeps renewing its attempts until they
finish. Of the live sessions of one stable slot and version, only the newest
claims new work and the older ones drain what they hold, so one process claims
at a time and handlers keep any serialization they get from running in one
process. An attempt is reclaimed once its lease expires or its owner session is
gone; reclaims count against the job's retry budget. A session expired for
longer than its timeout, with no attempt under a live lease, is removed by the
next session start or heartbeat, so a crashed worker does not stay behind as a
stale session.

Queue writes tolerate transient SQLite lock contention with asynchronous,
jittered retries bounded by the repository's existing two-second write budget.
This includes claims, progress, session/attempt heartbeats, and terminal updates,
which can contend with an enqueue transaction even through the same libSQL
client. Only statements rejected with SQLite busy/locked codes are retried;
attempt/session fencing is checked again by each statement. These database
retries do not invoke handlers or consume job retry counts.

If a handler succeeds but its completion write fails, the worker checks the
attempt token before recording a terminal `failed` job with **Reconciliation
required**. It does not retry the handler or run its failure callbacks. The
flag settles the batch and is visible in job status and failed jobs under the
normal retention policy. Verify the external effect before submitting the job
again. If completion actually committed and only its acknowledgement was lost,
the matching attempt reports success instead.

Run `brain diagnostics reconciliation` in the brain directory to list retained
flags, including silent jobs and batch members. Each line identifies a job by
`id`, `type` and `completedAt` (Unix milliseconds). The command does not boot a
worker, reveal job contents or change queue state. Match the ID and time against
the destination's receipts or logs. If the effect occurred, do not resend; if
it is uncertain, investigate before submitting new work.

While the flag itself cannot be written, the worker logs the job and attempt
IDs and retries only the flag while the queue is open. A database outage that
also prevents lease renewal and outlasts the lease or the worker can still
leave an ordinary expired claim. Handlers with irreversible effects should use
an idempotency key at the destination.

## Brain versions

A rolling deploy runs the old and new brain side by side on one queue database.
`JobQueueServiceConfig.brainVersion` (the shell passes its own version) makes
that overlap safe:

- every job records the semver version of the brain that queued it;
- a worker never claims, or reclaims after a lease expires, a job a newer brain
  queued;
- while a newer brain's worker session is live, an older worker claims nothing
  new; its in-flight attempts still renew and finish;
- a newer brain asking again for an older brain's pending job (`skip` or
  `coalesce`) raises that job to its own version;
- every worker session holds its own slot (`<slot>@<version>#<session>`), so
  the newer worker's session never supersedes the older one.

Jobs and sessions recorded before versions existed carry none: any worker runs
those jobs, and those sessions stop nobody. Comparison follows semver
precedence, prereleases included (`0.2.0-alpha.612` < `0.2.0-alpha.613`). A
rollback leaves jobs the newer brain queued pending until a brain at least that
new runs again.

## Lifecycle

`JobQueueWorkerConfig` controls the lifecycle:

- `workerSlotId` (or `BRAIN_JOB_WORKER_SLOT_ID`, default `default`) names the
  stable worker its sessions run as;
- `leaseDurationMs` and `attemptHeartbeatIntervalMs` control attempt leases;
- `workerHeartbeatIntervalMs` and `workerSessionTimeoutMs` control persisted
  session liveness;
- `defaultExecutionTimeoutMs` is the fallback job deadline;
- `cancellationGraceMs` bounds cooperative cancellation;
- `errorCallbackTimeoutMs` bounds an optional handler `onError` callback;
- `onUnhealthy` notifies the owning runtime when safe execution is no longer
  possible.

A handler can override the default deadline with `executionTimeoutMs`. The
deadline catches a stuck job, not a long one: every progress report that
advances the job — a changed progress value, total or message — starts the full
window again. A report that repeats the previous one, such as a reporter's own
heartbeat, does not. Every handler receives an `AbortSignal`. If a timed-out handler does not settle during
the cancellation grace period, the worker becomes unhealthy and stops claiming
jobs without releasing that attempt for an in-process retry. External process
supervision must replace such a worker. The shell runtime treats this state as
fatal: it records the reason and exits so the container restart policy can
replace the process. A bounded host watchdog separately handles event-loop
liveness failures that prevent the process from exiting itself.

## Deduplication

Deduplicating enqueue decisions are serialized in a database write transaction,
so separate web and worker processes sharing one queue database observe the same
result. Validation runs before the transaction; invalid input is rejected even
when an active job already matches.

| Strategy   | Pending match                                   | Processing-only match                 | No match |
| ---------- | ----------------------------------------------- | ------------------------------------- | -------- |
| `none`     | insert                                          | insert                                | insert   |
| `skip`     | return the pending ID                           | insert one pending successor          | insert   |
| `replace`  | fail the pending row and insert its replacement | insert one pending successor          | insert   |
| `coalesce` | advance and return the pending row              | advance and return the processing row | insert   |
| `once`     | return the pending ID                           | return the processing ID              | insert   |

`once` also returns the ID of a finished job, completed or failed, for as long
as the queue retains it. It is for work a job asks for again when it is run
again, and requires a `deduplicationKey`.

A non-empty `deduplicationKey` limits matching to jobs with the same metadata
key. An absent or empty key matches every active job of the same type. Candidate
selection is deterministic: the newest pending row by `(createdAt, id)` wins;
`coalesce` considers processing rows only when no pending row matches.
Pre-existing duplicate pending rows are not repaired implicitly.

Skipped and coalesced requests do not reserve projection job budget. Processing
attempt status, payload, ownership, and fencing fields are left unchanged.

The optional remote contract test uses `JOB_QUEUE_REMOTE_TEST_URL` and, when
required, `JOB_QUEUE_REMOTE_TEST_AUTH_TOKEN`:

```bash
bun test test/job-queue-remote-contract.test.ts
```

## Workers

Workers poll for queued jobs and dispatch them to registered handlers.

```typescript
const worker = JobQueueWorker.createFresh(jobQueue, progressMonitor, logger, {
  concurrency: 2,
  pollInterval: 100,
  autoStart: false,
});

await worker.start();
```

## Batch Operations

`BatchJobManager` stores batch totals and routing metadata in `job_batches`.
`job_batch_members` maps each requested operation to its job in the enqueue
transaction. Deduplicated operations count separately; a shared `rootJobId`
alone does not make a descendant a member. Payloads stay in `job_queue`.

Web and worker processes can read the same batch after restart. A producer
renews a 60-second admission lease every 20 seconds. A failed or expired
admission fails only the unfilled slots. Terminal summaries and errors remain
available for 24 hours even if the underlying jobs have been cleaned up.

The migration leaves existing jobs and worker sessions alone. Batches started
by older code lose their in-memory tracking on restart as before; their jobs
continue to run. Older code ignores the new tables on rollback. The worker
version gate still applies.

```typescript
const batchId = await batchJobManager.enqueueBatch(
  [
    { type: "entity:embed", data: { entityId: "1" } },
    { type: "entity:embed", data: { entityId: "2" } },
  ],
  {
    source: "example",
    metadata: { operationType: "batch_processing" },
  },
  "batch-123",
);

const status = await batchJobManager.getBatchStatus(batchId);
```

## License

AGPL-3.0-only
