import { Cause, Effect, Exit, Schedule } from "@brains/utils/effect";
import type { Logger } from "@brains/utils/logger";
import type {
  EmbeddingIndexStats,
  IndexReadinessOptions,
  IndexReadinessStatus,
} from "./types";

interface IndexReadinessPollingOptions {
  intervalMs: number;
  timeoutMs?: number;
}

type IndexReadinessAttempt<E> =
  | { readonly kind: "status"; readonly status: IndexReadinessStatus }
  | { readonly kind: "failure"; readonly error: E };

/**
 * Poll one readiness probe on a single schedule. The optional timeout limits
 * the schedule; without it, polling continues until readiness or interruption.
 * @internal
 */
export function makeIndexReadinessPollingEffect<E>(
  probe: Effect.Effect<IndexReadinessStatus, E>,
  options: IndexReadinessPollingOptions,
): Effect.Effect<IndexReadinessStatus, E> {
  return Effect.suspend(() => {
    let latestAttempt: IndexReadinessAttempt<E> | undefined;

    const attempt: Effect.Effect<IndexReadinessAttempt<E>> = probe.pipe(
      Effect.match({
        onFailure: (error): IndexReadinessAttempt<E> => {
          latestAttempt = { kind: "failure", error };
          return latestAttempt;
        },
        onSuccess: (status): IndexReadinessAttempt<E> => {
          latestAttempt = { kind: "status", status };
          return latestAttempt;
        },
      }),
    );

    const spaced = Schedule.spaced(options.intervalMs);
    const schedule =
      options.timeoutMs === undefined
        ? spaced
        : spaced.pipe(Schedule.upTo({ duration: options.timeoutMs }));

    return attempt.pipe(
      Effect.repeat({
        schedule,
        until: (result) => result.kind === "status" && result.status.ready,
      }),
      Effect.flatMap(() => {
        if (latestAttempt?.kind === "status") {
          return Effect.succeed(latestAttempt.status);
        }
        if (latestAttempt?.kind === "failure") {
          return Effect.fail(latestAttempt.error);
        }
        return Effect.die(
          new Error("Index readiness polling completed without an attempt"),
        );
      }),
    );
  });
}

/**
 * Poll the semantic index until it is ready, or until the options' timeout
 * or signal ends the wait. A failing probe is retried; the first failure of
 * a run of them is logged.
 */
export async function awaitIndexReadiness(
  readStatus: () => Promise<IndexReadinessStatus>,
  options: IndexReadinessOptions,
  logger: Logger,
): Promise<IndexReadinessStatus> {
  let probeFailed = false;
  const probe = Effect.tryPromise({
    try: () => readStatus(),
    catch: (error) => error,
  }).pipe(
    Effect.tapError((error) =>
      Effect.sync(() => {
        if (!probeFailed) {
          logger.warn("Semantic index readiness check failed; retrying", {
            error,
          });
          probeFailed = true;
        }
      }),
    ),
    Effect.tap(() =>
      Effect.sync(() => {
        probeFailed = false;
      }),
    ),
  );
  const polling = makeIndexReadinessPollingEffect(probe, {
    intervalMs: options.intervalMs ?? 250,
    ...(options.timeoutMs !== undefined && {
      timeoutMs: options.timeoutMs,
    }),
  });
  const exit = await Effect.runPromiseExit(polling, {
    ...(options.signal && { signal: options.signal }),
  });

  if (Exit.isFailure(exit)) {
    if (options.signal?.aborted) throw options.signal.reason;
    throw Cause.squash(exit.cause);
  }

  return exit.value;
}

/** The index is ready once nothing is queued, missing or stale. */
export function indexReadinessStatus(
  activeEmbeddingJobs: number,
  stats: EmbeddingIndexStats,
): IndexReadinessStatus {
  const completeWithoutFailures =
    activeEmbeddingJobs === 0 &&
    stats.missingEmbeddings === 0 &&
    stats.staleEmbeddings === 0;
  const degraded = completeWithoutFailures && stats.failedEmbeddings > 0;

  return {
    ready: completeWithoutFailures,
    degraded,
    activeEmbeddingJobs,
    missingEmbeddings: stats.missingEmbeddings,
    staleEmbeddings: stats.staleEmbeddings,
    failedEmbeddings: stats.failedEmbeddings,
    embeddableEntities: stats.embeddableEntities,
    embeddedEntities: stats.embeddedEntities,
  };
}
