import { existsSync } from "fs";
import { Cause, Effect, Exit } from "@brains/utils/effect";

const DEFAULT_DRAIN_POLL_INTERVAL_MS = 2000;
// Leave room for a five-minute projection attempt to expire and be retried.
const DEFAULT_DRAIN_TIMEOUT_MS = 600_000;

interface JobQueueLike {
  getActiveJobs(): Promise<Array<{ type: string }>>;
}

interface IndexReadinessLike {
  awaitIndexReady(options: { timeoutMs: number }): Promise<{
    ready: boolean;
    degraded: boolean;
    activeEmbeddingJobs: number;
    missingEmbeddings: number;
    staleEmbeddings: number;
    failedEmbeddings: number;
  }>;
}

/**
 * Whether prepareEvalEnvironment copied a prebuilt entity database into place.
 * Must be checked before bootEvalApp, which creates the database file itself.
 */
export function hasPrebuiltEvalDatabase(evalDbBase: string): boolean {
  return existsSync(`${evalDbBase}.db`);
}

export async function waitForJobsToDrain(
  jobQueue: JobQueueLike,
  options: { pollIntervalMs?: number; timeoutMs?: number } = {},
): Promise<void> {
  const pollIntervalMs =
    options.pollIntervalMs ?? DEFAULT_DRAIN_POLL_INTERVAL_MS;
  console.log("Waiting for jobs to drain...");

  const timeoutMs = options.timeoutMs ?? DEFAULT_DRAIN_TIMEOUT_MS;
  let lastStatus = "waiting for first queue read";
  const drain = Effect.gen(function* () {
    for (;;) {
      const active = yield* Effect.tryPromise({
        try: () => jobQueue.getActiveJobs(),
        catch: (error) => error,
      });
      if (active.length === 0) return;

      const byType = new Map<string, number>();
      for (const { type } of active) {
        byType.set(type, (byType.get(type) ?? 0) + 1);
      }
      lastStatus = `${active.length} jobs: ${[...byType]
        .map(([type, count]) => `${type}(${count})`)
        .join(" ")}`;
      console.log(`  ${lastStatus}`);
      yield* Effect.sleep(pollIntervalMs);
    }
  });
  const exit = await Effect.runPromiseExit(
    drain.pipe(
      Effect.timeoutOrElse({
        duration: timeoutMs,
        orElse: () =>
          Effect.fail(
            new Error(
              `Job drain timed out after ${timeoutMs}ms: ${lastStatus}`,
            ),
          ),
      }),
    ),
  );
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
}

export async function waitForIndexReadiness(
  entityService: IndexReadinessLike,
): Promise<void> {
  console.log("Waiting for semantic index readiness...");
  const status = await entityService.awaitIndexReady({ timeoutMs: 120_000 });

  if (!status.ready) {
    throw new Error(`Semantic index was not ready: ${JSON.stringify(status)}`);
  }

  if (status.degraded) {
    console.warn("Semantic index ready with degraded embeddings:", status);
  }
}
