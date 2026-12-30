import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import { withoutAddress } from "@brains/utils/without-address";

/** One thing the daily maintenance does, under the name its failure is logged with. */
export interface Chore {
  readonly name: string;
  run(signal: AbortSignal): Promise<unknown>;
}

/**
 * Do `work` for each record in turn, whatever became of the one before it,
 * and then fail if any did, with the first one's reason. Stops between two
 * when the brain does.
 */
export async function eachApart<T>(
  records: readonly T[],
  signal: AbortSignal,
  work: (record: T) => Promise<unknown>,
): Promise<void> {
  const failures: string[] = [];
  for (const record of records) {
    signal.throwIfAborted();
    await work(record).catch((error: unknown) => {
      failures.push(getErrorMessage(error));
    });
  }
  if (failures.length > 0)
    throw new Error(
      `${failures.length} of ${records.length} failed: ${failures[0]}`,
    );
}

/**
 * Do each chore in turn, whatever became of the one before it, and then fail
 * if any did: the page takes no more until a maintenance succeeds, and health
 * says so. Each failure is logged by itself, without an address it may quote.
 * A brain that shuts down stops between two chores, which is no failure.
 */
export async function runChores(
  chores: readonly Chore[],
  signal: AbortSignal,
  logger: Pick<Logger, "error">,
): Promise<void> {
  const failed: string[] = [];
  for (const chore of chores) {
    signal.throwIfAborted();
    try {
      await chore.run(signal);
    } catch (error) {
      signal.throwIfAborted();
      failed.push(chore.name);
      logger.error(`Paperstage maintenance: ${chore.name} failed`, {
        error: withoutAddress(getErrorMessage(error)),
      });
    }
  }
  if (failed.length > 0) throw new Error(`Failed: ${failed.join(", ")}`);
}
