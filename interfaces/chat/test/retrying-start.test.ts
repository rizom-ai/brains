import { describe, expect, it } from "bun:test";
import { RetryingStart, type RetrySchedule } from "../src/retrying-start";

interface Timer {
  readonly delayMs: number;
  readonly run: () => void;
  canceled: boolean;
}

/** A clock whose timers fire only when the test says so. */
function fakeClock(): { schedule: RetrySchedule; timers: Timer[] } {
  const timers: Timer[] = [];
  const schedule: RetrySchedule = (run, delayMs) => {
    const timer: Timer = { delayMs, run, canceled: false };
    timers.push(timer);
    return (): void => {
      timer.canceled = true;
    };
  };
  return { schedule, timers };
}

/** Fires the latest timer and waits for the attempt it starts to settle. */
async function fire(timers: Timer[], start: RetryingStart): Promise<void> {
  timers.at(-1)?.run();
  await start.settled();
}

function failingTimes(
  failures: number,
  error: unknown = new Error("unreachable"),
): { attempt: () => Promise<void>; attempts: () => number } {
  let attempts = 0;
  return {
    attempt: async (): Promise<void> => {
      attempts += 1;
      if (attempts <= failures) throw error;
    },
    attempts: (): number => attempts,
  };
}

describe("RetryingStart", () => {
  it("retries a failed start until it succeeds, reporting each failure once", async () => {
    const clock = fakeClock();
    const failures: Array<number | undefined> = [];
    const adapter = failingTimes(3);
    const start = new RetryingStart({
      attempt: adapter.attempt,
      baseDelayMs: 1_000,
      maxDelayMs: 60_000,
      onFailure: (_error, retryInMs): void => {
        failures.push(retryInMs);
      },
      schedule: clock.schedule,
    });

    await start.start();
    expect(start.status).toBe("retrying");
    expect(adapter.attempts()).toBe(1);

    await fire(clock.timers, start);
    await fire(clock.timers, start);
    expect(start.status).toBe("retrying");
    await fire(clock.timers, start);

    expect(start.status).toBe("started");
    expect(adapter.attempts()).toBe(4);
    expect(failures).toEqual([1_000, 2_000, 4_000]);
    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([
      1_000, 2_000, 4_000,
    ]);
  });

  it("caps the backoff", async () => {
    const clock = fakeClock();
    const start = new RetryingStart({
      attempt: failingTimes(Number.POSITIVE_INFINITY).attempt,
      baseDelayMs: 1_000,
      maxDelayMs: 5_000,
      onFailure: (): void => undefined,
      schedule: clock.schedule,
    });

    await start.start();
    await fire(clock.timers, start);
    await fire(clock.timers, start);
    await fire(clock.timers, start);
    await fire(clock.timers, start);

    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([
      1_000, 2_000, 4_000, 5_000, 5_000,
    ]);
    start.stop();
  });

  it("does not retry a failure no retry can get past", async () => {
    const clock = fakeClock();
    const refused = new Error("invalid credentials");
    const failures: Array<number | undefined> = [];
    const adapter = failingTimes(1, refused);
    const start = new RetryingStart({
      attempt: adapter.attempt,
      baseDelayMs: 1_000,
      maxDelayMs: 60_000,
      isPermanent: (error): boolean => error === refused,
      onFailure: (_error, retryInMs): void => {
        failures.push(retryInMs);
      },
      schedule: clock.schedule,
    });

    await start.start();

    expect(start.status).toBe("failed");
    expect(failures).toEqual([undefined]);
    expect(clock.timers).toEqual([]);
  });

  it("stops retrying when stopped", async () => {
    const clock = fakeClock();
    const adapter = failingTimes(Number.POSITIVE_INFINITY);
    const start = new RetryingStart({
      attempt: adapter.attempt,
      baseDelayMs: 1_000,
      maxDelayMs: 60_000,
      onFailure: (): void => undefined,
      schedule: clock.schedule,
    });

    await start.start();
    start.stop();

    expect(start.status).toBe("stopped");
    expect(clock.timers[0]?.canceled).toBe(true);
    // A timer that still fires after the stop starts nothing.
    clock.timers[0]?.run();
    await start.settled();
    expect(adapter.attempts()).toBe(1);
  });

  it("tells an attempt in flight that it was stopped", async () => {
    const clock = fakeClock();
    let release = (): void => undefined;
    let aborted: boolean | undefined;
    const start = new RetryingStart({
      attempt: async (signal): Promise<void> => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        aborted = signal.aborted;
      },
      baseDelayMs: 1_000,
      maxDelayMs: 60_000,
      onFailure: (): void => undefined,
      schedule: clock.schedule,
    });

    const starting = start.start();
    start.stop();
    release();
    await starting;

    expect(aborted).toBe(true);
    expect(start.status).toBe("stopped");
  });
});
