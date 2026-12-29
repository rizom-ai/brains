import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Runs `run` after `delayMs`; the function it returns cancels that. */
export type RetrySchedule = (run: () => void, delayMs: number) => () => void;

const timeoutSchedule: RetrySchedule = (run, delayMs) => {
  const timer = setTimeout(run, delayMs);
  return (): void => clearTimeout(timer);
};

export interface RetryingStartOptions {
  /**
   * One try at starting. The signal aborts when the start is stopped, so an
   * attempt that is still under way can leave nothing running behind it.
   */
  attempt: (signal: AbortSignal) => Promise<void>;
  /** The wait before the second try; it doubles from there. */
  baseDelayMs: number;
  maxDelayMs: number;
  /** A failure no retry can get past, such as refused credentials. */
  isPermanent?: ((error: unknown) => boolean) | undefined;
  /** Called once per failed try; retryInMs is absent when none follows. */
  onFailure: (error: unknown, retryInMs: number | undefined) => void;
  schedule?: RetrySchedule | undefined;
}

export type RetryingStartStatus =
  "stopped" | "starting" | "started" | "retrying" | "failed";

/** A start that failed once stays retrying, also during its next try. */
export const retryingStartMachine: StateMachine<
  RetryingStartStatus,
  "start" | "succeed" | "retry" | "fail" | "stop"
> = defineStateMachine({
  name: "start",
  initial: ["stopped"],
  states: ["stopped", "starting", "started", "retrying", "failed"],
  steps: {
    start: { from: ["stopped"], to: "starting" },
    succeed: { from: ["starting", "retrying"], to: "started" },
    retry: { from: ["starting", "retrying"], to: "retrying" },
    /** No retry can get past it. */
    fail: { from: ["starting", "retrying"], to: "failed" },
    stop: {
      from: ["stopped", "starting", "started", "retrying", "failed"],
      to: "stopped",
    },
  },
});

/**
 * Starts something that may not be reachable yet: a failed try is repeated
 * with capped exponential backoff until it succeeds or the start is stopped.
 */
export class RetryingStart {
  private readonly options: RetryingStartOptions;
  private readonly schedule: RetrySchedule;
  private controller: AbortController | undefined;
  private cancelTimer: (() => void) | undefined;
  private current: Promise<void> = Promise.resolve();
  private state: RetryingStartStatus = "stopped";

  constructor(options: RetryingStartOptions) {
    this.options = options;
    this.schedule = options.schedule ?? timeoutSchedule;
  }

  get status(): RetryingStartStatus {
    return this.state;
  }

  /** The first try. Resolves once it has settled, whichever way. */
  start(): Promise<void> {
    const starting = retryingStartMachine.next(this.state, "start");
    if (!starting) return this.current;
    const controller = new AbortController();
    this.controller = controller;
    this.state = starting;
    return this.run(controller, 0);
  }

  stop(): void {
    this.controller?.abort(new Error("Start stopped"));
    this.controller = undefined;
    this.cancelTimer?.();
    this.cancelTimer = undefined;
    this.state = retryingStartMachine.take(this.state, "stop");
  }

  /** Resolves when the try under way, if any, has settled. */
  settled(): Promise<void> {
    return this.current;
  }

  private run(controller: AbortController, failures: number): Promise<void> {
    this.current = this.attempt(controller, failures);
    return this.current;
  }

  private async attempt(
    controller: AbortController,
    failures: number,
  ): Promise<void> {
    const { signal } = controller;
    try {
      await this.options.attempt(signal);
      if (!signal.aborted)
        this.state = retryingStartMachine.take(this.state, "succeed");
    } catch (error) {
      if (signal.aborted) return;
      if (this.options.isPermanent?.(error)) {
        this.state = retryingStartMachine.take(this.state, "fail");
        this.options.onFailure(error, undefined);
        return;
      }
      const retryInMs = Math.min(
        this.options.maxDelayMs,
        this.options.baseDelayMs * 2 ** Math.min(failures, 30),
      );
      this.state = retryingStartMachine.take(this.state, "retry");
      this.options.onFailure(error, retryInMs);
      this.cancelTimer = this.schedule(() => {
        if (signal.aborted) return;
        void this.run(controller, failures + 1);
      }, retryInMs);
    }
  }
}
