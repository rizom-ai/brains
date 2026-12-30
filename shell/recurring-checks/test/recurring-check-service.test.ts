import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "bun:test";
import { createClient, type Transaction } from "@libsql/client";
import {
  createMockProgressReporter,
  createSilentLogger,
  createTestDatabase,
  waitUntil,
} from "@brains/test-utils";
import { Effect } from "@brains/utils/effect";
import { deferred } from "@brains/utils/deferred";
import type { Clock } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import {
  JobQueueService,
  type JobHandler,
  type JobQueueEnqueueRequest,
} from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateRecordValue,
  RuntimeStateScopeOptions,
} from "@brains/runtime-state";
import { TestSchedulerBackend } from "@brains/scheduler/test";
import type {
  ScheduledJob,
  SchedulerBackend,
  SchedulerCallback,
} from "@brains/scheduler";
import {
  RECURRING_CHECK_JOB_TYPE,
  RecurringCheckService,
  createRecurringCheckSchedule,
  getPreviousOccurrence,
} from "../src";

class MemoryRuntimeState implements IRuntimeStateNamespace {
  private readonly values = new Map<string, unknown>();

  snapshot(): unknown[] {
    return [...this.values.values()];
  }

  scoped<T, TInput = T>(
    options: RuntimeStateScopeOptions<T, TInput>,
  ): IRuntimeStateStore<T, TInput> {
    const prefix = `${options.namespace}:`;
    return {
      get: async (key): Promise<T | null> => {
        const value = this.values.get(`${prefix}${key}`);
        return value === undefined ? null : options.schema.parse(value);
      },
      has: async (key): Promise<boolean> => this.values.has(`${prefix}${key}`),
      set: async (key, value): Promise<void> => {
        this.values.set(`${prefix}${key}`, options.schema.parse(value));
      },
      setIfNotExists: async (key, value): Promise<boolean> => {
        const fullKey = `${prefix}${key}`;
        if (this.values.has(fullKey)) return false;
        this.values.set(fullKey, options.schema.parse(value));
        return true;
      },
      compareAndSet: async (key, expected, value): Promise<boolean> => {
        const fullKey = `${prefix}${key}`;
        const stored = this.values.get(fullKey);
        if (
          stored === undefined ||
          !isDeepStrictEqual(options.schema.parse(stored), expected)
        ) {
          return false;
        }
        this.values.set(fullKey, options.schema.parse(value));
        return true;
      },
      delete: async (key): Promise<boolean> =>
        this.values.delete(`${prefix}${key}`),
      list: async (listOptions = {}): Promise<RuntimeStateRecordValue<T>[]> => {
        const records: RuntimeStateRecordValue<T>[] = [];
        for (const [key, value] of this.values) {
          if (!key.startsWith(prefix)) continue;
          const localKey = key.slice(prefix.length);
          if (
            listOptions.keyPrefix !== undefined &&
            !localKey.startsWith(listOptions.keyPrefix)
          ) {
            continue;
          }
          records.push({
            key: localKey,
            value: options.schema.parse(value),
            createdAt: new Date(0),
            updatedAt: new Date(0),
          });
        }
        return records;
      },
      clear: async (): Promise<number> => {
        const keys = [...this.values.keys()].filter((key) =>
          key.startsWith(prefix),
        );
        for (const key of keys) this.values.delete(key);
        return keys.length;
      },
    };
  }
}

class TestJobQueue {
  readonly enqueued: JobQueueEnqueueRequest[] = [];
  readonly unregistered: string[] = [];
  enqueueHook:
    ((request: JobQueueEnqueueRequest) => Promise<string>) | undefined;
  private readonly handlers = new Map<string, JobHandler>();

  registerHandler(type: string, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  unregisterHandler(type: string): void {
    this.handlers.delete(type);
    this.unregistered.push(type);
  }

  hasHandler(type: string): boolean {
    return this.handlers.has(type);
  }

  enqueue(request: JobQueueEnqueueRequest): Promise<string> {
    this.enqueued.push(request);
    return (
      this.enqueueHook?.(request) ??
      Promise.resolve(`job-${this.enqueued.length}`)
    );
  }

  async processLatest(): Promise<void> {
    const request = this.enqueued.at(-1);
    if (!request) throw new Error("No queued job");
    const handler = this.handlers.get(request.type);
    if (!handler) throw new Error(`No handler for ${request.type}`);
    const data = handler.validateAndParse(request.data);
    if (data === null) throw new Error("Invalid test job");
    await handler.process(
      data,
      "job",
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }
}

class DrainingSchedulerBackend implements SchedulerBackend {
  private stopResolver: (() => void) | undefined;

  scheduleCron(
    _expression: string,
    _callback: SchedulerCallback,
  ): ScheduledJob {
    return {
      stop: (): Promise<void> =>
        new Promise<void>((resolve) => {
          this.stopResolver = resolve;
        }),
    };
  }

  scheduleInterval(): ScheduledJob {
    throw new Error("Unexpected interval schedule");
  }

  validateCron(): void {}

  resolveStop(): void {
    this.stopResolver?.();
  }
}

const logger = createSilentLogger();

/**
 * The clock a fixture reads unless its test brings its own TestClock. It holds
 * one instant: the tests that use it never advance time.
 */
const fixtureClock: Clock.Clock = await Effect.runPromise(
  Effect.scoped(
    TestClock.make().pipe(
      Effect.tap((clock) =>
        clock.setTime(Date.parse("2026-07-14T12:00:00.000Z")),
      ),
    ),
  ),
);

interface CreateServiceOptions {
  /** The state another process's service already uses. */
  state?: MemoryRuntimeState;
  clock?: Clock.Clock;
  onInboxAlert?: () => void;
  delivery?: (body: string, idempotencyKey: string) => Promise<boolean | void>;
}

interface ServiceFixture<TScheduler extends SchedulerBackend> {
  service: RecurringCheckService;
  scheduler: TScheduler;
  queue: TestJobQueue;
  state: MemoryRuntimeState;
  delivered: string[];
  /** The idempotency key each delivery attempt carried, in order. */
  deliveryKeys: string[];
}

function createService<TScheduler extends SchedulerBackend>(
  options: CreateServiceOptions & { scheduler: TScheduler },
): ServiceFixture<TScheduler>;
function createService(
  options?: CreateServiceOptions,
): ServiceFixture<TestSchedulerBackend>;
function createService(
  options: CreateServiceOptions & { scheduler?: SchedulerBackend } = {},
): ServiceFixture<SchedulerBackend> {
  const clock = options.clock ?? fixtureClock;
  const scheduler = options.scheduler ?? new TestSchedulerBackend({ clock });
  const queue = new TestJobQueue();
  const state = options.state ?? new MemoryRuntimeState();
  const delivered: string[] = [];
  const deliveryKeys: string[] = [];
  const service = new RecurringCheckService({
    brainId: "brain.example",
    scheduler,
    runtimeState: state,
    jobQueue: queue,
    logger,
    clock,
    ...(options.onInboxAlert ? { onInboxAlert: options.onInboxAlert } : {}),
    delivery: {
      deliver: async (alert, { idempotencyKey }): Promise<boolean | void> => {
        deliveryKeys.push(idempotencyKey);
        const outcome = options.delivery
          ? await options.delivery(alert.body, idempotencyKey)
          : undefined;
        if (outcome !== false) delivered.push(alert.body);
        return outcome;
      },
    },
  });
  return { service, scheduler, queue, state, delivered, deliveryKeys };
}

describe("RecurringCheckService", () => {
  it("abandons its unused durable handler exactly once", () => {
    const { service, queue } = createService();

    expect(queue.hasHandler(RECURRING_CHECK_JOB_TYPE)).toBe(true);
    service.abandon();
    service.abandon();

    expect(queue.hasHandler(RECURRING_CHECK_JOB_TYPE)).toBe(false);
    expect(queue.unregistered).toEqual([RECURRING_CHECK_JOB_TYPE]);
  });

  it("refuses synchronous abandonment while running", async () => {
    const { service, queue } = createService();
    await service.start();

    expect(() => service.abandon()).toThrow(
      "Cannot abandon a running recurring check service",
    );

    await service.stop();
    service.abandon();
    expect(queue.hasHandler(RECURRING_CHECK_JOB_TYPE)).toBe(false);
  });

  it("creates stable, staggered UTC schedules", () => {
    const first = createRecurringCheckSchedule(
      "brain.example",
      "agent:directory-scan",
      "daily",
    );
    const repeat = createRecurringCheckSchedule(
      "brain.example",
      "agent:directory-scan",
      "daily",
    );
    const otherBrain = createRecurringCheckSchedule(
      "other.example",
      "agent:directory-scan",
      "daily",
    );

    expect(first).toEqual(repeat);
    expect(first.offsetMs).toBeLessThan(first.periodMs);
    expect(otherBrain.offsetMs).not.toBe(first.offsetMs);
  });

  it("aligns weekly occurrences to a Sunday-start UTC week", () => {
    const schedule = {
      expression: "0 9 * * 1",
      offsetMs: 33 * 60 * 60 * 1_000,
      periodMs: 7 * 24 * 60 * 60 * 1_000,
      anchorMs: 3 * 24 * 60 * 60 * 1_000,
    };

    expect(
      getPreviousOccurrence(
        new Date("2026-07-14T12:00:00.000Z"),
        schedule,
      ).toISOString(),
    ).toBe("2026-07-13T09:00:00.000Z");
  });

  it("enqueues one catch-up job on first startup", async () => {
    const { service, scheduler, queue } = createService();
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({}),
    });

    await service.start();

    expect(queue.enqueued).toHaveLength(1);
    expect(queue.enqueued[0]?.type).toBe(RECURRING_CHECK_JOB_TYPE);
    expect(queue.enqueued[0]?.options).toMatchObject({
      maxRetries: 3,
      deduplication: "skip",
      deduplicationKey: "agent:directory-scan",
    });
    expect(scheduler.getCronExpressions()).toHaveLength(1);
  });

  it("accepts a package-scoped plugin id, as declared plugins have", async () => {
    const { service, queue } = createService();
    service.namespace("@fixture/reading-entities:bookmark").register({
      id: "stale-pages",
      cadence: "weekly",
      run: async () => ({}),
    });
    await service.start();

    expect(queue.enqueued[0]?.options).toMatchObject({
      deduplicationKey: "@fixture/reading-entities:bookmark:stale-pages",
    });
    for (const invalid of ["", "has space", "@scope/name", "name:Upper"]) {
      expect(() =>
        service.namespace(invalid).register({
          id: "check",
          cadence: "daily",
          run: async () => ({}),
        }),
      ).toThrow("Invalid recurring-check plugin ID");
    }
    await service.stop();
  });

  it("does not enqueue another catch-up after a successful occurrence", async () => {
    const { service, queue } = createService();
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({}),
    });
    await service.start();
    await queue.processLatest();
    await service.stop();

    await service.start();

    expect(queue.enqueued).toHaveLength(1);
  });

  it("shares Effect TestClock time with the scheduler and persisted run state", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const { service, scheduler, queue, state } = createService({ clock });
        service.namespace("agent").register({
          id: "directory-scan",
          cadence: "daily",
          run: async () => ({}),
        });
        yield* Effect.promise(() => service.start());
        yield* Effect.promise(() => queue.processLatest());

        const schedule = createRecurringCheckSchedule(
          "brain.example",
          "agent:directory-scan",
          "daily",
        );
        const start = clock.currentTimeMillisUnsafe();
        const previous = getPreviousOccurrence(new Date(start), schedule);
        const next = previous.getTime() + schedule.periodMs;
        yield* TestClock.adjust(next - start);
        yield* Effect.promise(() => scheduler.runDue());
        yield* Effect.promise(() => queue.processLatest());

        expect(queue.enqueued).toHaveLength(2);
        expect(state.snapshot()).toContainEqual({
          kind: "last-success",
          checkId: "agent:directory-scan",
          at: new Date(next).toISOString(),
        });
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("waits for scheduled callbacks to drain when the service stops", async () => {
    const scheduler = new DrainingSchedulerBackend();
    const { service } = createService({ scheduler });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({}),
    });
    await service.start();

    let stopSettled = false;
    const stopping = service.stop().then(() => {
      stopSettled = true;
    });
    await Promise.resolve();
    expect(stopSettled).toBe(false);

    scheduler.resolveStop();
    await stopping;
    expect(stopSettled).toBe(true);
  });

  it.each(["stop", "unregisterPlugin"] as const)(
    "%s drains sibling schedules before reporting a cleanup failure",
    async (method) => {
      const failed = new Error("Schedule shutdown failed");
      const entered = deferred();
      const release = deferred();
      let stopCalls = 0;
      const scheduler: SchedulerBackend = {
        scheduleCron: (): ScheduledJob => ({
          stop: (): Promise<void> => {
            stopCalls += 1;
            if (stopCalls === 1) return Promise.reject(failed);
            entered.resolve();
            return release.promise;
          },
        }),
        scheduleInterval: (): never => {
          throw new Error("Unexpected interval schedule");
        },
        validateCron: (): void => {},
      };
      const { service } = createService({ scheduler });
      for (const id of ["first", "second"]) {
        service
          .namespace("agent")
          .register({ id, cadence: "daily", run: async () => ({}) });
      }
      await service.start();
      let settled = false;
      const closing = (
        method === "stop" ? service.stop() : service.unregisterPlugin("agent")
      ).catch((error: unknown) => {
        settled = true;
        return error;
      });
      try {
        await entered.promise;
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(settled).toBe(false);
      } finally {
        release.resolve();
      }
      expect(await closing).toBe(failed);
      expect(stopCalls).toBe(2);
    },
  );

  it.each([
    ["stop", "check"],
    ["stop", "catch-up"],
    ["unregisterPlugin", "check"],
    ["unregisterPlugin", "catch-up"],
  ] as const)(
    "%s drains admitted %s work after a synchronous schedule shutdown failure",
    async (method, work) => {
      const failed = Object.freeze({ message: "Schedule shutdown threw" });
      const entered = deferred();
      const release = deferred();
      let stopCalls = 0;
      const scheduler: SchedulerBackend = {
        scheduleCron: (): ScheduledJob => ({
          stop: (): Promise<void> => {
            stopCalls += 1;
            throw failed;
          },
        }),
        scheduleInterval: (): never => {
          throw new Error("Unexpected interval schedule");
        },
        validateCron: (): void => {},
      };
      const { service, queue, state } = createService({ scheduler });
      let checkSignal: AbortSignal | undefined;
      service.namespace("agent").register({
        id: "blocked",
        cadence: "daily",
        run: async ({ signal }) => {
          checkSignal = signal;
          entered.resolve();
          await release.promise;
          return {};
        },
      });
      if (work === "catch-up") {
        queue.enqueueHook = async (): Promise<string> => {
          entered.resolve();
          await release.promise;
          return "blocked-job";
        };
      }
      const starting = service.start();
      if (work === "check") await starting;
      const active =
        work === "check" ? service.runNow("agent:blocked") : starting;
      const observed = active.catch((error: unknown) => error);
      await entered.promise;
      let settled = false;
      const closing = (
        method === "stop" ? service.stop() : service.unregisterPlugin("agent")
      )
        .catch((error: unknown) => error)
        .finally(() => {
          settled = true;
        });
      try {
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(settled).toBe(false);
        if (work === "check") expect(checkSignal?.aborted).toBe(true);
      } finally {
        release.resolve();
        await Promise.allSettled([starting, observed]);
      }
      expect(await closing).toBe(failed);
      if (work === "check") expect(await observed).toBe(checkSignal?.reason);
      expect(state.snapshot()).toEqual([]);
      await service.unregisterPlugin("agent");
      expect(stopCalls).toBe(1);
    },
  );

  it("reports synchronous and asynchronous schedule shutdown failures together", async () => {
    const failures = [
      new Error("First schedule failed"),
      new Error("Second schedule failed"),
    ];
    let stopCalls = 0;
    const scheduler: SchedulerBackend = {
      scheduleCron: (): ScheduledJob => ({
        stop: (): Promise<void> => {
          const failure = failures[stopCalls++];
          if (stopCalls === 1) throw failure;
          return Promise.reject(failure);
        },
      }),
      scheduleInterval: (): never => {
        throw new Error("Unexpected interval schedule");
      },
      validateCron: (): void => {},
    };
    const { service } = createService({ scheduler });
    for (const id of ["first", "second"]) {
      service
        .namespace("agent")
        .register({ id, cadence: "daily", run: async () => ({}) });
    }
    await service.start();
    const error = await service.stop().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AggregateError);
    if (!(error instanceof AggregateError))
      throw new Error("Expected aggregate failure");
    expect(error.errors).toEqual(failures);
    expect(stopCalls).toBe(2);
  });

  it("aborts an active check when the service stops", async () => {
    const { service } = createService();
    let observedSignal: AbortSignal | undefined;
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async ({ signal }) => {
        observedSignal = signal;
        markStarted?.();
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        });
      },
    });
    const run = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await started;

    await service.stop();

    expect(observedSignal?.aborted).toBe(true);
    expect(await run).toEqual(new Error("Recurring check service stopped"));
  });

  it("aborts an active check when it is unregistered", async () => {
    const { service } = createService();
    let observedSignal: AbortSignal | undefined;
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const unregister = service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async ({ signal }) => {
        observedSignal = signal;
        markStarted?.();
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        });
      },
    });
    const run = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await started;

    unregister();
    await Promise.resolve();
    expect(observedSignal?.aborted).toBe(true);
    expect(await run).toEqual(
      new Error("Recurring check unregistered: agent:directory-scan"),
    );
    await service.stop();
  });

  it("waits for active plugin checks to settle during unregister", async () => {
    const { service } = createService();
    let observedSignal: AbortSignal | undefined;
    let markStarted: (() => void) | undefined;
    let releaseRun: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      releaseRun = resolve;
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async ({ signal }) => {
        observedSignal = signal;
        markStarted?.();
        await blocked;
        return {};
      },
    });
    const run = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await started;

    let unregisterSettled = false;
    const unregistering = service.unregisterPlugin("agent").then(() => {
      unregisterSettled = true;
    });
    await Promise.resolve();
    expect(observedSignal?.aborted).toBe(true);
    expect(unregisterSettled).toBe(false);

    releaseRun?.();
    await unregistering;
    expect(await run).toEqual(
      new Error("Recurring check plugin unregistered: agent"),
    );
  });

  it.each(["stop", "unregisterPlugin"] as const)(
    "%s waits for the underlying callback even when it ignores cancellation",
    async (method) => {
      const { service, state } = createService();
      const entered = deferred();
      const aborted = deferred();
      const release = deferred();
      let callbackFinished = false;
      service.namespace("agent").register({
        id: "directory-scan",
        cadence: "daily",
        run: async ({ signal }) => {
          signal.addEventListener("abort", () => aborted.resolve(), {
            once: true,
          });
          entered.resolve();
          await release.promise;
          callbackFinished = true;
          return {};
        },
      });
      const running = service
        .runNow("agent:directory-scan")
        .catch((error: unknown) => error);
      await entered.promise;
      let closed = false;
      const closing = (
        method === "stop" ? service.stop() : service.unregisterPlugin("agent")
      ).then(() => {
        closed = true;
      });
      try {
        await aborted.promise;
        // Flush runnable microtasks without using a duration-based sleep.
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(closed).toBe(false);
      } finally {
        release.resolve();
        await closing;
      }
      expect(callbackFinished).toBe(true);
      expect(await running).toEqual(
        new Error(
          method === "stop"
            ? "Recurring check service stopped"
            : "Recurring check plugin unregistered: agent",
        ),
      );
      expect(state.snapshot()).toEqual([]);
    },
  );

  it("owns a run before an injected state adapter can reenter shutdown", async () => {
    const { service } = createService();
    const entered = deferred();
    const release = deferred();
    const store = service["state"];
    const list = store.list.bind(store);
    let closing: Promise<void> | undefined;
    let closed = false;
    store.list = async (options): ReturnType<typeof list> => {
      closing = service.stop().then(() => {
        closed = true;
      });
      entered.resolve();
      await release.promise;
      return list(options);
    };
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({}),
    });
    const running = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await entered.promise;
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(closed).toBe(false);
    } finally {
      release.resolve();
      await closing;
    }
    expect(await running).toEqual(new Error("Recurring check service stopped"));
  });

  it("drains admitted alert delivery without recording cancelled checks as successful", async () => {
    const entered = deferred();
    const release = deferred();
    const { service, state } = createService({
      delivery: async (): Promise<boolean> => {
        entered.resolve();
        await release.promise;
        return true;
      },
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [{ dedupeKey: "alert", title: "Alert", body: "Body" }],
      }),
    });
    const running = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await entered.promise;
    let closed = false;
    const closing = service.stop().then(() => {
      closed = true;
    });
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(closed).toBe(false);
    } finally {
      release.resolve();
      await closing;
    }
    expect(await running).toEqual(new Error("Recurring check service stopped"));
    expect(state.snapshot()).toEqual([
      expect.objectContaining({ kind: "alert", status: "delivered" }),
    ]);
  });

  it("keeps unrelated plugin checks available during unregister", async () => {
    const { service } = createService();
    let releaseRun: (() => void) | undefined;
    const blocked = new Promise<void>((resolve) => {
      releaseRun = resolve;
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => {
        await blocked;
        return {};
      },
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "weekly",
      run: async () => ({}),
    });
    const activeRun = service
      .runNow("agent:directory-scan")
      .catch((error: unknown) => error);
    await Promise.resolve();

    const unregistering = service.unregisterPlugin("agent");
    expect(service.getRegisteredCheckIds()).toEqual([
      "monitoring:health-check",
    ]);
    expect(await service.runNow("monitoring:health-check")).toBe(true);

    releaseRun?.();
    await unregistering;
    await activeRun;
  });

  it("drains admitted catch-up enqueue work during plugin unregister", async () => {
    const { service, queue } = createService();
    await service.start();
    let releaseEnqueue: (() => void) | undefined;
    const blockedEnqueue = new Promise<void>((resolve) => {
      releaseEnqueue = resolve;
    });
    queue.enqueueHook = async (): Promise<string> => {
      await blockedEnqueue;
      return "job-catch-up";
    };
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({}),
    });
    await Promise.resolve();

    let unregisterSettled = false;
    const unregistering = service.unregisterPlugin("agent").then(() => {
      unregisterSettled = true;
    });
    await Promise.resolve();
    expect(unregisterSettled).toBe(false);

    releaseEnqueue?.();
    await unregistering;
    expect(queue.enqueued).toHaveLength(1);
  });

  it("does not overlap runs of the same check", async () => {
    const { service } = createService();
    let release: (() => void) | undefined;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => {
        await blocked;
        return {};
      },
    });

    const first = service.runNow("agent:directory-scan");
    expect(await service.runNow("agent:directory-scan")).toBe(false);
    release?.();
    expect(await first).toBe(true);
  });

  it("dedupes an unchanged condition and delivers a changed episode", async () => {
    let signals = 0;
    const { service, delivered } = createService({
      onInboxAlert: (): void => {
        signals++;
      },
    });
    let episode = 1;
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: `episode-${episode}`,
            title: "Sightings",
            body: episode === 1 ? "one" : "two",
          },
        ],
      }),
    });

    await service.runNow("agent:directory-scan");
    await service.runNow("agent:directory-scan");
    episode = 2;
    await service.runNow("agent:directory-scan");

    expect(delivered).toEqual(["one", "two"]);
    expect(signals).toBe(2);
  });

  it("sends an alert once when its run dies between delivery and the delivered mark", async () => {
    // A provider that honours idempotency keys, as the email transport does:
    // a repeated key answers the original send without sending again.
    const sent = new Map<string, string>();
    let dieAfterSend = true;
    const { service, deliveryKeys, state } = createService({
      delivery: async (body, idempotencyKey) => {
        if (!sent.has(idempotencyKey)) sent.set(idempotencyKey, body);
        if (dieAfterSend) {
          dieAfterSend = false;
          // The send went out; the run dies before it records delivery.
          throw new Error("killed before the delivered mark");
        }
        return true;
      },
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: "database-down",
            title: "Database health check failed",
            body: "The primary database did not answer the health check.",
          },
        ],
      }),
    });

    const killed = await service.runNow("monitoring:health-check").then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(killed).toEqual(new Error("killed before the delivered mark"));
    expect(await service.runNow("monitoring:health-check")).toBe(true);

    expect([...sent.values()]).toEqual([
      "The primary database did not answer the health check.",
    ]);
    expect(deliveryKeys).toHaveLength(2);
    expect(deliveryKeys[1]).toBe(deliveryKeys[0]);
    expect(deliveryKeys[0]?.length).toBeLessThanOrEqual(200);
    expect(state.snapshot()).toContainEqual(
      expect.objectContaining({ kind: "alert", status: "delivered" }),
    );
  });

  it("keeps an alert dismissed in one process while another delivers it", async () => {
    const state = new MemoryRuntimeState();
    const sending = deferred<void>();
    const sent = deferred<boolean>();
    const worker = createService({
      state,
      delivery: (): Promise<boolean> => {
        sending.resolve();
        return sent.promise;
      },
    });
    const web = createService({ state });
    [worker, web].forEach(({ service }) =>
      service.namespace("monitoring").register({
        id: "health-check",
        cadence: "daily",
        run: async () => ({
          alerts: [{ dedupeKey: "down", title: "Down", body: "It is down." }],
        }),
      }),
    );

    const run = worker.service.runNow("monitoring:health-check");
    await sending.promise;
    const [open] = await web.service.listOpenAlerts();
    if (!open) throw new Error("The alert was not listed");
    await web.service.resolveOpenAlert(open.id);
    sent.resolve(true);
    await run;

    expect(await web.service.listOpenAlerts()).toEqual([]);
    expect(state.snapshot()).toContainEqual(
      expect.objectContaining({ kind: "alert", status: "resolved" }),
    );
  });

  it("gives each alert and each episode its own idempotency key", async () => {
    const { service, deliveryKeys } = createService();
    let episode = 1;
    service.namespace("agents").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [
          { dedupeKey: `sighting-${episode}`, title: "Sighting", body: "One." },
          { dedupeKey: "conflict", title: "Conflict", body: "Two." },
        ],
      }),
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({
        alerts: [{ dedupeKey: "conflict", title: "Conflict", body: "Three." }],
      }),
    });

    await service.runNow("agents:directory-scan");
    episode = 2;
    await service.runNow("agents:directory-scan");
    await service.runNow("monitoring:health-check");

    expect(deliveryKeys).toHaveLength(4);
    expect(new Set(deliveryKeys).size).toBe(4);
  });

  it("keeps one open alert when the notification channel is unavailable", async () => {
    let channelAvailable = false;
    const { service, delivered } = createService({
      delivery: async () => channelAvailable,
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: "database-down",
            title: "Database health check failed",
            body: "The primary database did not answer the health check.",
          },
        ],
      }),
    });

    expect(await service.runNow("monitoring:health-check")).toBe(true);
    const beforeDelivery = await service.listOpenAlerts();
    expect(beforeDelivery).toHaveLength(1);
    expect(beforeDelivery[0]).toMatchObject({
      checkId: "monitoring:health-check",
      title: "Database health check failed",
      body: "The primary database did not answer the health check.",
    });
    expect(delivered).toEqual([]);

    channelAvailable = true;
    expect(await service.runNow("monitoring:health-check")).toBe(true);
    expect(delivered).toEqual([
      "The primary database did not answer the health check.",
    ]);
    expect(await service.listOpenAlerts()).toEqual(beforeDelivery);
  });

  it("resolves an open alert and does not redeliver the same episode", async () => {
    let channelAvailable = false;
    const { service, delivered } = createService({
      delivery: async () => channelAvailable,
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: "database-down",
            title: "Database health check failed",
            body: "The primary database did not answer the health check.",
          },
        ],
      }),
    });
    await service.runNow("monitoring:health-check");
    const alert = (await service.listOpenAlerts())[0];
    if (!alert) throw new Error("Expected an open alert");

    await service.resolveOpenAlert(alert.id);
    channelAvailable = true;
    await service.runNow("monitoring:health-check");

    expect(await service.listOpenAlerts()).toEqual([]);
    expect(delivered).toEqual([]);
  });

  it("does not reopen an alert when resolution races with delivery", async () => {
    let markDeliveryStarted: (() => void) | undefined;
    let releaseDelivery: (() => void) | undefined;
    const deliveryStarted = new Promise<void>((resolve) => {
      markDeliveryStarted = resolve;
    });
    const deliveryBlocked = new Promise<void>((resolve) => {
      releaseDelivery = resolve;
    });
    const { service } = createService({
      delivery: async () => {
        markDeliveryStarted?.();
        await deliveryBlocked;
      },
    });
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: "database-down",
            title: "Database health check failed",
            body: "The primary database did not answer the health check.",
          },
        ],
      }),
    });

    const run = service.runNow("monitoring:health-check");
    await deliveryStarted;
    const alert = (await service.listOpenAlerts())[0];
    if (!alert) throw new Error("Expected an open alert");
    const resolving = service.resolveOpenAlert(alert.id);
    releaseDelivery?.();
    await Promise.all([run, resolving]);

    expect(await service.listOpenAlerts()).toEqual([]);
  });

  it("does not project a passing recurring check", async () => {
    const { service } = createService();
    service.namespace("monitoring").register({
      id: "health-check",
      cadence: "daily",
      run: async () => ({}),
    });

    await service.runNow("monitoring:health-check");

    expect(await service.listOpenAlerts()).toEqual([]);
  });

  it("keeps channel-only alerts out of the open-attention projection", async () => {
    const { service, delivered } = createService();
    service.namespace("inbox").register({
      id: "daily-digest",
      cadence: "daily",
      includeInInbox: false,
      run: async () => ({
        alerts: [
          {
            dedupeKey: "digest-2026-08-11",
            title: "Inbox digest",
            body: "Three open items.",
          },
        ],
      }),
    });

    await service.runNow("inbox:daily-digest");

    expect(delivered).toEqual(["Three open items."]);
    expect(await service.listOpenAlerts()).toEqual([]);
  });

  it("lets one alert stay channel-only without hiding its check's other alerts", async () => {
    const { service, delivered } = createService();
    service.namespace("agents").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [
          {
            dedupeKey: "sighting-rollup",
            title: "New sighting",
            body: "One new sighting.",
            includeInInbox: false,
          },
          {
            dedupeKey: "identity-conflict",
            title: "Identity conflict",
            body: "One identity conflict needs review.",
          },
        ],
      }),
    });

    await service.runNow("agents:directory-scan");

    expect(delivered).toEqual([
      "One new sighting.",
      "One identity conflict needs review.",
    ]);
    expect(await service.listOpenAlerts()).toEqual([
      expect.objectContaining({
        title: "Identity conflict",
        body: "One identity conflict needs review.",
      }),
    ]);
  });

  it("suppresses pending delivery while retaining open alerts", async () => {
    let attempts = 0;
    const { service, state } = createService({
      delivery: async () => {
        attempts += 1;
        throw new Error("delivery failed");
      },
    });
    const checks = service.namespace("agent");
    const unregister = checks.register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [{ dedupeKey: "episode-1", title: "Sightings", body: "one" }],
      }),
    });
    const firstAttempt = service.runNow("agent:directory-scan");
    await expect(firstAttempt).rejects.toThrow("delivery failed");
    await firstAttempt.catch(() => undefined);
    unregister();
    checks.register({
      id: "directory-scan",
      cadence: "daily",
      deliverAlerts: false,
      run: async () => ({
        alerts: [{ dedupeKey: "episode-2", title: "Sightings", body: "two" }],
      }),
    });

    expect(await service.runNow("agent:directory-scan")).toBe(true);
    expect(attempts).toBe(1);
    expect(state.snapshot()).not.toContainEqual(
      expect.objectContaining({ kind: "alert", status: "pending" }),
    );
    expect(await service.listOpenAlerts()).toEqual([
      expect.objectContaining({
        checkId: "agent:directory-scan",
        title: "Sightings",
        body: "one",
      }),
      expect.objectContaining({
        checkId: "agent:directory-scan",
        title: "Sightings",
        body: "two",
      }),
    ]);
  });

  it("retries pending delivery even when the domain result becomes empty", async () => {
    let attempts = 0;
    let runs = 0;
    const { service, queue, delivered } = createService({
      delivery: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("delivery failed");
      },
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => {
        runs += 1;
        return runs === 1
          ? {
              alerts: [
                { dedupeKey: "episode-1", title: "Sightings", body: "one" },
              ],
            }
          : {};
      },
    });
    await service.start();

    const firstAttempt = queue.processLatest();
    await expect(firstAttempt).rejects.toThrow("delivery failed");
    await firstAttempt.catch(() => undefined);
    await queue.processLatest();

    expect(attempts).toBe(2);
    expect(delivered).toEqual(["one"]);
    expect(runs).toBe(2);
  });

  it("stores every alert, then says so, before it sends any", async () => {
    const steps: string[] = [];
    const state = new MemoryRuntimeState();
    const { service } = createService({
      state,
      delivery: async (body) => {
        steps.push(`sent ${body}`);
      },
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [
          { dedupeKey: "first", title: "First", body: "one" },
          { dedupeKey: "second", title: "Second", body: "two" },
        ],
        recorded: async (): Promise<void> => {
          steps.push(`recorded ${state.snapshot().length}`);
        },
      }),
    });

    await service.runNow("agent:directory-scan");

    expect(steps).toEqual(["recorded 2", "sent one", "sent two"]);
  });

  it("sends the other alerts when one cannot be sent, and fails the run", async () => {
    const { service, delivered } = createService({
      delivery: async (body) => {
        if (body === "one") throw new Error("refused");
      },
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => ({
        alerts: [
          { dedupeKey: "first", title: "First", body: "one" },
          { dedupeKey: "second", title: "Second", body: "two" },
        ],
      }),
    });

    await expect(service.runNow("agent:directory-scan")).rejects.toThrow(
      "refused",
    );

    expect(delivered).toEqual(["two"]);
    expect(
      (await service.listOpenAlerts()).map(({ title }) => title).sort(),
    ).toEqual(["First", "Second"]);
  });

  it("runs the check while an earlier alert cannot be sent", async () => {
    let runs = 0;
    const { service, delivered } = createService({
      delivery: async (body) => {
        if (body === "one") throw new Error("refused");
      },
    });
    service.namespace("agent").register({
      id: "directory-scan",
      cadence: "daily",
      run: async () => {
        runs += 1;
        return {
          alerts: [
            runs === 1
              ? { dedupeKey: "first", title: "First", body: "one" }
              : { dedupeKey: "second", title: "Second", body: "two" },
          ],
        };
      },
    });
    const run = (): Promise<unknown> => service.runNow("agent:directory-scan");

    await expect(run()).rejects.toThrow("refused");
    await expect(run()).rejects.toThrow("refused");

    expect(runs).toBe(2);
    expect(delivered).toEqual(["two"]);
  });
});

/**
 * A service on a real job queue whose file a second client — the other
 * process — can hold, so an enqueue is refused the way it is in production:
 * after the queue's whole enqueue budget.
 */
interface ContendedQueueFixture {
  scheduler: TestSchedulerBackend;
  service: RecurringCheckService;
  refusals: unknown[];
  firstFireAt: number;
  periodMs: number;
  unregister(): void;
  holdQueue(): Promise<Transaction>;
  queuedRuns(): Promise<number>;
  cleanup(): Promise<void>;
}

async function createContendedQueueFixture(
  clock: Clock.Clock,
  options: { start?: boolean } = {},
): Promise<ContendedQueueFixture> {
  const database = await createTestDatabase({
    prefix: "recurring-check-contention-",
    filename: "brain-jobs.db",
    migrate: (url) => migrateJobQueue({ url }, logger),
  });
  const queue = JobQueueService.createFresh({ url: database.url }, logger);
  await queue.initialize();
  const refusals: unknown[] = [];
  const scheduler = new TestSchedulerBackend({ clock });
  const service = new RecurringCheckService({
    brainId: "brain.example",
    scheduler,
    runtimeState: new MemoryRuntimeState(),
    jobQueue: {
      enqueue: (request): Promise<string> =>
        queue.enqueue(request).catch((error: unknown) => {
          refusals.push(error);
          throw error;
        }),
      registerHandler: (type, handler, pluginId): void => {
        queue.registerHandler(type, handler, pluginId);
      },
      unregisterHandler: (type): void => {
        queue.unregisterHandler(type);
      },
    },
    delivery: { deliver: async (): Promise<boolean> => true },
    logger,
    clock,
  });
  const unregister = service.namespace("agent").register({
    id: "directory-scan",
    cadence: "daily",
    run: async () => ({}),
  });
  if (options.start !== false) {
    await service.start();
    // Settle the startup catch-up; the scheduled run is the one under test.
    for (const job of await queue.getActiveJobs([RECURRING_CHECK_JOB_TYPE])) {
      await queue.complete(job.id, {});
    }
  }
  const worker = database.track(createClient({ url: database.url }));
  const schedule = createRecurringCheckSchedule(
    "brain.example",
    "agent:directory-scan",
    "daily",
  );
  return {
    scheduler,
    service,
    refusals,
    firstFireAt:
      getPreviousOccurrence(
        new Date(clock.currentTimeMillisUnsafe()),
        schedule,
      ).getTime() + schedule.periodMs,
    periodMs: schedule.periodMs,
    unregister,
    holdQueue: (): Promise<Transaction> => worker.transaction("write"),
    queuedRuns: async (): Promise<number> =>
      (await queue.getActiveJobs([RECURRING_CHECK_JOB_TYPE])).length,
    cleanup: async (): Promise<void> => {
      await service.stop();
      queue.close();
      await database.cleanup();
    },
  };
}

function withTestClock(
  body: (clock: TestClock.TestClock) => Promise<void>,
): Promise<void> {
  return Effect.runPromise(
    TestClock.testClockWith((clock) => Effect.promise(() => body(clock))).pipe(
      Effect.provide(TestClock.layer()),
    ),
  );
}

async function release(held: Transaction): Promise<void> {
  if (!held.closed) await held.rollback();
  held.close();
}

/** Advance the shared clock until the refused run has been retried. */
async function waitForRefusals(
  clock: TestClock.TestClock,
  fixture: ContendedQueueFixture,
  count: number,
): Promise<void> {
  await waitUntil(
    async () => {
      await Effect.runPromise(clock.adjust(1_000));
      return fixture.refusals.length >= count;
    },
    `${count} refused enqueues`,
    { timeoutMs: 10_000, intervalMs: 50 },
  );
}

// Lets a retry that was just refused settle into its backoff sleep.
const RETRY_SETTLE_MS = 50;

describe("RecurringCheckService refused scheduled runs", () => {
  it("enqueues a refused scheduled run once the queue is released", async () => {
    await withTestClock(async (clock) => {
      const fixture = await createContendedQueueFixture(clock);
      const held = await fixture.holdQueue();
      try {
        await Effect.runPromise(clock.setTime(fixture.firstFireAt));
        await fixture.scheduler.runDue();
        expect(fixture.refusals).toHaveLength(1);
        await release(held);

        await waitUntil(
          async () => {
            await Effect.runPromise(clock.adjust(1_000));
            return (await fixture.queuedRuns()) === 1;
          },
          "the refused run to be queued",
          { timeoutMs: 5_000, intervalMs: 20 },
        );
        await Effect.runPromise(clock.adjust(5 * 60_000));
        await Bun.sleep(RETRY_SETTLE_MS);
        expect(await fixture.queuedRuns()).toBe(1);
        expect(fixture.refusals).toHaveLength(1);
      } finally {
        await release(held);
        await fixture.cleanup();
      }
    });
  }, 20_000);

  it("stops retrying a refused run when the next scheduled run arrives", async () => {
    await withTestClock(async (clock) => {
      const fixture = await createContendedQueueFixture(clock);
      const held = await fixture.holdQueue();
      try {
        await Effect.runPromise(clock.setTime(fixture.firstFireAt));
        await fixture.scheduler.runDue();
        await waitForRefusals(clock, fixture, 2);
        await Bun.sleep(RETRY_SETTLE_MS);

        // The retry wakes just before the next run; its next backoff would
        // reach past it, so this refusal is the last.
        const nextFireAt = fixture.firstFireAt + fixture.periodMs;
        await Effect.runPromise(clock.setTime(nextFireAt - 1));
        await waitUntil(
          () => fixture.refusals.length === 3,
          "the last retry to be refused",
          { timeoutMs: 5_000 },
        );
        await Bun.sleep(RETRY_SETTLE_MS);
        await release(held);

        // Past the next run without firing it: nothing retries any more.
        await Effect.runPromise(clock.adjust(10 * 60_000));
        await Bun.sleep(RETRY_SETTLE_MS);
        expect(await fixture.queuedRuns()).toBe(0);
        expect(fixture.refusals).toHaveLength(3);

        await fixture.scheduler.runDue();
        expect(await fixture.queuedRuns()).toBe(1);
      } finally {
        await release(held);
        await fixture.cleanup();
      }
    });
  }, 30_000);

  it("retries a refused startup catch-up until the queue admits it", async () => {
    await withTestClock(async (clock) => {
      const fixture = await createContendedQueueFixture(clock, {
        start: false,
      });
      const held = await fixture.holdQueue();
      try {
        await fixture.service.start();
        expect(fixture.refusals).toHaveLength(1);
        await release(held);

        await waitUntil(
          async () => {
            await Effect.runPromise(clock.adjust(1_000));
            return (await fixture.queuedRuns()) === 1;
          },
          "the refused catch-up to be queued",
          { timeoutMs: 5_000, intervalMs: 20 },
        );
        expect(fixture.refusals).toHaveLength(1);
      } finally {
        await release(held);
        await fixture.cleanup();
      }
    });
  }, 20_000);

  it("stops retrying a refused run when its check is unregistered", async () => {
    await withTestClock(async (clock) => {
      const fixture = await createContendedQueueFixture(clock);
      const held = await fixture.holdQueue();
      try {
        await Effect.runPromise(clock.setTime(fixture.firstFireAt));
        await fixture.scheduler.runDue();
        await waitForRefusals(clock, fixture, 2);
        await Bun.sleep(RETRY_SETTLE_MS);

        fixture.unregister();
        await Bun.sleep(RETRY_SETTLE_MS);
        await release(held);
        await Effect.runPromise(clock.adjust(10 * 60_000));
        await Bun.sleep(RETRY_SETTLE_MS);

        expect(await fixture.queuedRuns()).toBe(0);
        expect(fixture.refusals).toHaveLength(2);
      } finally {
        await release(held);
        await fixture.cleanup();
      }
    });
  }, 20_000);

  it("leaves nothing retrying after a stop when two runs were refused at once", async () => {
    await withTestClock(async (clock) => {
      const scheduler = new TestSchedulerBackend({ clock });
      const refusals: Array<() => void> = [];
      let attempts = 0;
      const service = new RecurringCheckService({
        brainId: "brain.example",
        scheduler,
        runtimeState: new MemoryRuntimeState(),
        jobQueue: {
          enqueue: (): Promise<string> => {
            attempts += 1;
            return new Promise((_resolve, reject) => {
              refusals.push(() => reject(new Error("database is locked")));
            });
          },
          registerHandler: (): void => {},
          unregisterHandler: (): void => {},
        },
        delivery: { deliver: async (): Promise<boolean> => true },
        logger,
        clock,
      });
      service.namespace("agent").register({
        id: "directory-scan",
        cadence: "daily",
        run: async () => ({}),
      });
      const schedule = createRecurringCheckSchedule(
        "brain.example",
        "agent:directory-scan",
        "daily",
      );

      // The startup catch-up still waits on the queue as the next run is due.
      const started = service.start();
      await waitUntil(() => attempts === 1, "the catch-up to be enqueued");
      await Effect.runPromise(
        clock.setTime(
          getPreviousOccurrence(
            new Date(clock.currentTimeMillisUnsafe()),
            schedule,
          ).getTime() + schedule.periodMs,
        ),
      );
      const due = scheduler.runDue();
      await waitUntil(() => attempts === 2, "the scheduled run to be enqueued");
      refusals.forEach((refuse) => refuse());
      await Promise.all([started, due]);
      await Bun.sleep(RETRY_SETTLE_MS);

      await service.stop();
      await Effect.runPromise(clock.adjust(10 * 60_000));
      await Bun.sleep(RETRY_SETTLE_MS);

      expect(attempts).toBe(2);
    });
  }, 20_000);

  it("stops retrying a refused run when the service stops", async () => {
    await withTestClock(async (clock) => {
      const fixture = await createContendedQueueFixture(clock);
      const held = await fixture.holdQueue();
      try {
        await Effect.runPromise(clock.setTime(fixture.firstFireAt));
        await fixture.scheduler.runDue();
        await waitForRefusals(clock, fixture, 2);
        await Bun.sleep(RETRY_SETTLE_MS);

        await fixture.service.stop();
        await release(held);
        await Effect.runPromise(clock.adjust(10 * 60_000));
        await Bun.sleep(RETRY_SETTLE_MS);

        expect(await fixture.queuedRuns()).toBe(0);
        expect(fixture.refusals).toHaveLength(2);
      } finally {
        await release(held);
        await fixture.cleanup();
      }
    });
  }, 20_000);
});
