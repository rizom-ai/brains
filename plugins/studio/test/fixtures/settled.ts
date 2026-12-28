import { waitUntil } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { act } from "react";

/** One turn for timers that are due, then React renders what they changed. */
const flush = (): Promise<void> =>
  act(async () => {
    await Bun.sleep(1);
  });

/** Wait until the page shows something, rendering while it waits. */
export function untilShown(
  isShown: () => boolean,
  description: string,
  timeoutMs?: number,
): Promise<void> {
  return waitUntil(
    async () => {
      await flush();
      return isShown();
    },
    description,
    { intervalMs: 0, ...(timeoutMs !== undefined && { timeoutMs }) },
  );
}

/**
 * Wait until nothing is on its way to the page. An answer reaches the page a
 * few turns after it arrives, and what it renders may ask for more, so the
 * page is only done once it stays idle for several turns.
 */
export function untilIdle(
  isBusy: () => boolean,
  description = "the page to settle",
): Promise<void> {
  const staysIdle = async (turns: number): Promise<boolean> => {
    if (turns === 0) return true;
    await flush();
    return !isBusy() && staysIdle(turns - 1);
  };
  return waitUntil(() => staysIdle(3), description, { intervalMs: 0 });
}

export interface RequestWatch {
  /** The same fetch, with every request counted until it is answered. */
  watch: (fetch: FetchLike) => FetchLike;
  /**
   * An answer the test keeps back, or a poll that waits for news: until it
   * comes, the page does not wait for this request.
   */
  held: <T>(answer: Promise<T>) => Promise<T>;
  /** Wait until every request that is not held was answered and rendered. */
  settle: () => Promise<void>;
}

export function watchRequests(): RequestWatch {
  let unanswered = 0;
  return {
    watch:
      (fetch): FetchLike =>
      async (input, init) => {
        unanswered += 1;
        try {
          return await fetch(input, init);
        } finally {
          unanswered -= 1;
        }
      },
    held: async <T>(answer: Promise<T>): Promise<T> => {
      unanswered -= 1;
      try {
        return await answer;
      } finally {
        unanswered += 1;
      }
    },
    settle: () => untilIdle(() => unanswered > 0, "the requests to settle"),
  };
}
