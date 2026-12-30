import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import type {
  DirectorySyncRuntime,
  DirectorySyncScheduler,
} from "./directory-sync-runtime";

/**
 * What a role does when the broker underneath it is replaced.
 *
 * A proven-safe replacement leaves web and worker running, so those roles
 * survive with an ambiguous past: whatever the old owner was executing may or
 * may not have landed, and the client deliberately refuses to re-run it from
 * intent — that is how one commit becomes two.
 *
 * Repository state settles it instead. Replaying from the durable checkpoint
 * queues anything that reached the checkout without being enqueued, and queues
 * nothing at all if the lost operation never landed.
 */

export interface OwnerRecoveryClient {
  admitsMutations(): Promise<boolean>;
  /** Nothing while changes are admitted already. */
  reopenAdmission(replay: () => Promise<unknown>): Promise<unknown>;
}

/**
 * Bind replay and admission to one attached generation.
 *
 * A failed candidate must not overwrite global recovery state for the active
 * generation, and a candidate must never be opened after replaying a different
 * checkout. Keeping the client in this closure makes that identity structural.
 */
export function createOwnerRecoveryReplay<
  TClient extends OwnerRecoveryClient,
>(options: {
  client: () => TClient | undefined;
  replay: (client: TClient) => Promise<unknown>;
}): () => Promise<void> {
  return async (): Promise<void> => {
    const client = options.client();
    if (!client) throw new Error("Git broker client is unavailable");
    await client.reopenAdmission(() => options.replay(client));
  };
}

/** How often a serving role asks whether its owner still admits changes. */
const ADMISSION_CHECK_INTERVAL_MS = 5_000;

export interface OwnerRecoveryOptions {
  logger: Logger;
  scheduler: DirectorySyncScheduler;
  replay: () => Promise<unknown>;
}

export interface OwnerRecovery {
  replaced(brokerId: string): void;
  /** The owner is the same one, and holds changes until it is reconciled. */
  admissionClosed(): void;
}

export function createOwnerRecovery(
  options: OwnerRecoveryOptions,
): OwnerRecovery {
  let consecutiveFailures = 0;
  let recovering = false;

  const scheduleReplay = (delayMs: number): void => {
    recovering = true;
    options.scheduler.scheduleTrailing(
      "git-owner-replacement",
      delayMs,
      async (): Promise<void> => {
        try {
          await options.replay();
          consecutiveFailures = 0;
          recovering = false;
        } catch (error) {
          consecutiveFailures += 1;
          options.logger.error("Reconciling with the Git broker failed", {
            error: getErrorMessage(error),
            consecutiveFailures,
          });
          // Keep admission closed while retrying from durable state. The cap
          // avoids both a tight failure loop and an ever-growing outage delay.
          const retryDelayMs = Math.min(
            1_000 * 2 ** (consecutiveFailures - 1),
            30_000,
          );
          scheduleReplay(retryDelayMs);
        }
      },
    );
  };

  return {
    replaced(brokerId): void {
      options.logger.warn(
        "Git broker was replaced; reconciling from the checkout",
        { brokerId },
      );
      // Scheduled rather than awaited: this is reported from inside the
      // operation that reattached, so replaying here would re-enter a client
      // that is still mid-call. The keyed trailing schedule also collapses a
      // burst of reports for one replacement into one replay.
      scheduleReplay(0);
    },
    admissionClosed(): void {
      // One already under way retries at its own pace until it succeeds.
      if (recovering) return;
      options.logger.warn(
        "Git broker holds changes; reconciling from the checkout",
      );
      scheduleReplay(0);
    },
  };
}

/**
 * Notice an owner that stopped admitting changes while it kept answering, as
 * one does that could not write its journal. Whichever process asked for the
 * work met the failure, so the serving role, which alone can reconcile, asks.
 */
export function watchAdmission(options: {
  runtime: Pick<DirectorySyncRuntime, "schedulePeriodic">;
  client: OwnerRecoveryClient;
  recovery: OwnerRecovery;
}): void {
  options.runtime.schedulePeriodic(ADMISSION_CHECK_INTERVAL_MS, async () => {
    // One that cannot be reached is reported by the connection itself.
    const admits = await options.client.admitsMutations().catch(() => true);
    if (!admits) options.recovery.admissionClosed();
  });
}
