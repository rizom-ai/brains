import { Cause, Effect, Exit } from "@brains/utils/effect";
import type { Clock } from "@brains/utils/effect";
import type {
  IJobQueueService,
  JobHandler,
  JobOptions,
} from "@brains/job-queue";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/runtime-state";
import type { ScheduledJob, SchedulerBackend } from "@brains/scheduler";
import { computeContentHash } from "@brains/utils/hash";
import type { Logger } from "@brains/utils/logger";
import {
  DEFAULT_RETRY_FIRST_DELAY_MS,
  DEFAULT_RETRY_MAX_DELAY_MS,
  retryWithBackoff,
} from "@brains/utils/retry-backoff";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import { alertMachine } from "./alert-machine";
import {
  recurringAlertSchema,
  recurringCheckResultSchema,
  type IRecurringChecksNamespace,
  type RecurringAlert,
  type RecurringCheckCadence,
  type RecurringCheckDefinition,
  type RecurringCheckOpenAlert,
} from "./types";

export const RECURRING_CHECK_JOB_TYPE = "shell:recurring-check" as const;

const DAY_MS = 24 * 60 * 60 * 1_000;
const WEEK_MS = 7 * DAY_MS;
const FIRST_SUNDAY_UTC_MS = 3 * DAY_MS;

const recurringCheckJobSchema = z.strictObject({ checkId: z.string().min(1) });
type RecurringCheckJob = z.infer<typeof recurringCheckJobSchema>;

const recurringCheckStateSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<
      {
        kind: z.ZodLiteral<"last-success">;
        checkId: z.ZodString;
        at: z.ZodString;
      },
      z.core.$strict
    >,
    z.ZodObject<
      {
        kind: z.ZodLiteral<"alert">;
        checkId: z.ZodString;
        dedupeKey: z.ZodString;
        status: z.ZodEnum<{
          pending: "pending";
          suppressed: "suppressed";
          delivered: "delivered";
          resolved: "resolved";
        }>;
        alert: typeof recurringAlertSchema;
        observedAt: z.ZodString;
        includeInInbox: z.ZodOptional<z.ZodBoolean>;
        deliveredAt: z.ZodOptional<z.ZodString>;
        resolvedAt: z.ZodOptional<z.ZodString>;
      },
      z.core.$strict
    >,
  ],
  "kind"
> = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("last-success"),
    checkId: z.string(),
    at: z.string().datetime(),
  }),
  z.strictObject({
    kind: z.literal("alert"),
    checkId: z.string(),
    dedupeKey: z.string(),
    status: z.enum(["pending", "suppressed", "delivered", "resolved"]),
    alert: recurringAlertSchema,
    observedAt: z.string().datetime(),
    includeInInbox: z.boolean().optional(),
    deliveredAt: z.string().datetime().optional(),
    resolvedAt: z.string().datetime().optional(),
  }),
]);

type RecurringCheckState = z.output<typeof recurringCheckStateSchema>;
type StoredAlert = Extract<RecurringCheckState, { kind: "alert" }>;

interface ActiveCheck {
  controller: AbortController;
  settled: Promise<void>;
}

interface EnqueueRetry {
  controller: AbortController;
  settled: Promise<void>;
}

interface RegisteredCheck {
  definition: RecurringCheckDefinition;
  pluginId: string;
  scheduledJob?: ScheduledJob | undefined;
  enqueueRetry?: EnqueueRetry | undefined;
  activeCheck?: ActiveCheck | undefined;
  catchUpTasks: Set<Promise<void>>;
  releasePromise?: Promise<void> | undefined;
}

/**
 * The job-queue operations recurring checks perform.
 *
 * IJobQueueService carries two dozen members; asking for all of them meant a
 * test could not supply three without asserting it was the whole service.
 */
export type RecurringCheckJobQueue = Pick<
  IJobQueueService,
  "enqueue" | "registerHandler" | "unregisterHandler"
>;

/** How one alert is delivered, the same on every attempt. */
export interface RecurringAlertDeliveryOptions {
  /**
   * Stable for the alert's episode, so a run that dies after the send and
   * before recording it resends under the same key, which the provider
   * answers without sending twice.
   */
  idempotencyKey: string;
}

export interface RecurringCheckDelivery {
  /** Return false when no delivery channel is currently registered. */
  deliver(
    alert: RecurringAlert,
    options: RecurringAlertDeliveryOptions,
  ): Promise<boolean | void>;
}

export interface RecurringCheckServiceOptions {
  brainId: string;
  scheduler: SchedulerBackend;
  runtimeState: IRuntimeStateNamespace;
  jobQueue: RecurringCheckJobQueue;
  delivery: RecurringCheckDelivery;
  onInboxAlert?: () => void;
  logger: Logger;
  /** Effect clock shared with scheduler tests. Defaults to the live clock. */
  clock?: Clock.Clock | undefined;
}

export interface RecurringCheckSchedule {
  expression: string;
  offsetMs: number;
  periodMs: number;
  anchorMs: number;
}

export class RecurringCheckService {
  private readonly brainId: string;
  private readonly scheduler: SchedulerBackend;
  private readonly state: IRuntimeStateStore<RecurringCheckState>;
  private readonly jobQueue: RecurringCheckJobQueue;
  private readonly delivery: RecurringCheckDelivery;
  private readonly onInboxAlert: (() => void) | undefined;
  private readonly logger: Logger;
  private readonly clock: Clock.Clock | undefined;
  private readonly checks = new Map<string, RegisteredCheck>();
  private readonly pluginChecks = new Map<string, Set<RegisteredCheck>>();
  private readonly alertOperations = new KeyedSerialQueue();
  private handlerRegistered = false;
  private started = false;
  private stopPromise: Promise<void> | null = null;

  constructor(options: RecurringCheckServiceOptions) {
    this.brainId = options.brainId;
    this.scheduler = options.scheduler;
    this.jobQueue = options.jobQueue;
    this.delivery = options.delivery;
    this.onInboxAlert = options.onInboxAlert;
    this.logger = options.logger.child("RecurringCheckService");
    this.clock = options.clock;
    this.state = options.runtimeState.scoped({
      namespace: "shell.recurring-checks",
      schema: recurringCheckStateSchema,
    });

    const handler: JobHandler<
      typeof RECURRING_CHECK_JOB_TYPE,
      RecurringCheckJob,
      void
    > = {
      validateAndParse: (data): RecurringCheckJob | null => {
        const parsed = recurringCheckJobSchema.safeParse(data);
        return parsed.success ? parsed.data : null;
      },
      process: async (data): Promise<void> => {
        await this.runNow(data.checkId);
      },
    };
    this.jobQueue.registerHandler(RECURRING_CHECK_JOB_TYPE, handler, "shell");
    this.handlerRegistered = true;
  }

  /** Roll back an installed but stopped service during shell construction. */
  abandon(): void {
    if (this.started) {
      throw new Error("Cannot abandon a running recurring check service");
    }
    if (!this.handlerRegistered) return;
    this.jobQueue.unregisterHandler(RECURRING_CHECK_JOB_TYPE);
    this.handlerRegistered = false;
  }

  namespace(pluginId: string): IRecurringChecksNamespace {
    return {
      register: (check): (() => void) => this.register(pluginId, check),
    };
  }

  register(pluginId: string, definition: RecurringCheckDefinition): () => void {
    assertValidPluginId(pluginId);
    assertValidIdentifier(definition.id, "check ID");
    const checkId = `${pluginId}:${definition.id}`;
    if (this.checks.has(checkId)) {
      throw new Error(`Recurring check already registered: ${checkId}`);
    }

    const registered: RegisteredCheck = {
      pluginId,
      definition: { ...definition, id: checkId },
      catchUpTasks: new Set(),
    };
    this.checks.set(checkId, registered);
    const pluginChecks = this.pluginChecks.get(pluginId) ?? new Set();
    pluginChecks.add(registered);
    this.pluginChecks.set(pluginId, pluginChecks);
    if (this.started) {
      this.schedule(registered);
      void this.trackCatchUp(registered).catch((error) => {
        this.logger.error(
          `Failed to enqueue recurring check ${checkId}`,
          error,
        );
      });
    }

    return (): void => {
      void this.releaseRegisteredCheck(
        registered,
        new Error(`Recurring check unregistered: ${checkId}`),
      ).catch((error) => {
        this.logger.error(
          `Failed to unregister recurring check ${checkId}`,
          error,
        );
      });
    };
  }

  async unregisterPlugin(pluginId: string): Promise<void> {
    const registered = [...(this.pluginChecks.get(pluginId) ?? [])];
    await this.drainCleanupTasks(
      registered.map((check) =>
        this.releaseRegisteredCheck(
          check,
          new Error(`Recurring check plugin unregistered: ${pluginId}`),
        ),
      ),
    );
  }

  async start(): Promise<void> {
    if (this.started) return;
    if (this.stopPromise) {
      await this.stopPromise;
      this.stopPromise = null;
    }
    this.started = true;
    for (const registered of this.checks.values()) this.schedule(registered);
    await Promise.all(
      [...this.checks.values()].map((registered) =>
        this.trackCatchUp(registered),
      ),
    );
  }

  stop(): Promise<void> {
    this.stopPromise ??= this.stopChecks();
    return this.stopPromise;
  }

  private async stopChecks(): Promise<void> {
    this.started = false;
    const stopError = new Error("Recurring check service stopped");
    const registered = [...this.pluginChecks.values()].flatMap((checks) => [
      ...checks,
    ]);
    await this.drainCleanupTasks(
      registered.map(
        (check) =>
          check.releasePromise ?? this.settleRegisteredCheck(check, stopError),
      ),
    );
  }

  async runNow(checkId: string, signal?: AbortSignal): Promise<boolean> {
    signal?.throwIfAborted();
    const registered = this.checks.get(checkId);
    if (!registered) throw new Error(`Unknown recurring check: ${checkId}`);
    if (registered.activeCheck) {
      this.logger.debug(`Skipping overlapping recurring check: ${checkId}`);
      return false;
    }

    const controller = new AbortController();
    const runSignal = signal
      ? AbortSignal.any([controller.signal, signal])
      : controller.signal;
    const activeCheck: ActiveCheck = {
      controller,
      settled: Promise.resolve(),
    };
    registered.activeCheck = activeCheck;
    // Publish complete ownership before invoking any injected adapter.
    const run = Promise.resolve().then(() =>
      this.executeRegisteredCheck(registered, runSignal),
    );
    const clearActiveCheck = (): void => {
      if (registered.activeCheck === activeCheck) {
        delete registered.activeCheck;
      }
    };
    activeCheck.settled = run.then(clearActiveCheck, clearActiveCheck);
    return run;
  }

  private async executeRegisteredCheck(
    registered: RegisteredCheck,
    runSignal: AbortSignal,
  ): Promise<boolean> {
    const checkId = registered.definition.id;
    let admitted: Promise<void> | undefined;
    const performCheck = async (effectSignal: AbortSignal): Promise<void> => {
      const checkSignal = AbortSignal.any([runSignal, effectSignal]);
      const deliverAlerts = registered.definition.deliverAlerts !== false;
      const refusals: unknown[] = [];
      if (deliverAlerts) {
        refusals.push(...(await this.flushPendingAlerts(checkId)));
      } else {
        await this.suppressPendingAlerts(checkId);
      }
      checkSignal.throwIfAborted();
      const { recorded, ...rawResult } = await registered.definition.run({
        signal: checkSignal,
      });
      checkSignal.throwIfAborted();
      const result = recurringCheckResultSchema.parse(rawResult);
      const keys: string[] = [];
      for (const alert of result.alerts ?? []) {
        checkSignal.throwIfAborted();
        keys.push(
          await this.recordAlert(checkId, alert, {
            deliver: deliverAlerts,
            includeInInbox:
              alert.includeInInbox ??
              registered.definition.includeInInbox !== false,
          }),
        );
      }
      await recorded?.();
      if (deliverAlerts) {
        refusals.push(...(await this.deliverAlerts(keys, checkSignal)));
      }
      checkSignal.throwIfAborted();
      throwAll(refusals, "Recurring alerts could not be delivered");
      await this.state.set(this.lastSuccessKey(checkId), {
        kind: "last-success",
        checkId,
        at: this.currentTime().toISOString(),
      });
    };
    const execution = Effect.tryPromise({
      try: (effectSignal) => {
        admitted = performCheck(effectSignal);
        return admitted;
      },
      catch: (error) => error,
    });

    const exit = await Effect.runPromiseExit(execution, {
      signal: runSignal,
    });
    // Effect interruption cannot cancel an uncooperative Promise. Drain the
    // admitted work before releasing its owner; the Exit retains its failure.
    if (admitted) await Promise.allSettled([admitted]);
    if (Exit.isSuccess(exit)) return true;
    if (runSignal.aborted) throw runSignal.reason;
    throw Cause.squash(exit.cause);
  }

  getRegisteredCheckIds(): string[] {
    return [...this.checks.keys()];
  }

  private trackCatchUp(registered: RegisteredCheck): Promise<void> {
    const task = this.enqueueCatchUpIfNeeded(registered);
    registered.catchUpTasks.add(task);
    const remove = (): void => {
      registered.catchUpTasks.delete(task);
    };
    void task.then(remove, remove);
    return task;
  }

  private releaseRegisteredCheck(
    registered: RegisteredCheck,
    reason: Error,
  ): Promise<void> {
    if (registered.releasePromise) return registered.releasePromise;
    const checkId = registered.definition.id;
    if (this.checks.get(checkId) === registered) {
      this.checks.delete(checkId);
    }

    const release = this.releaseRegisteredCheckOnce(registered, reason);
    registered.releasePromise = release;
    return release;
  }

  private async releaseRegisteredCheckOnce(
    registered: RegisteredCheck,
    reason: Error,
  ): Promise<void> {
    try {
      await this.settleRegisteredCheck(registered, reason);
    } finally {
      const pluginChecks = this.pluginChecks.get(registered.pluginId);
      pluginChecks?.delete(registered);
      if (pluginChecks?.size === 0) {
        this.pluginChecks.delete(registered.pluginId);
      }
    }
  }

  private async settleRegisteredCheck(
    registered: RegisteredCheck,
    reason: Error,
  ): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    if (registered.scheduledJob) {
      const scheduledJob = registered.scheduledJob;
      delete registered.scheduledJob;
      try {
        tasks.push(scheduledJob.stop());
      } catch (error) {
        // An adapter may throw before returning its Promise. Report that
        // failure only after the other admitted work has been drained.
        tasks.push(Promise.reject(error));
      }
    }
    if (registered.activeCheck) {
      registered.activeCheck.controller.abort(reason);
      tasks.push(registered.activeCheck.settled);
    }
    tasks.push(...registered.catchUpTasks);
    tasks.push(this.cancelEnqueueRetry(registered));

    await this.drainCleanupTasks(tasks);
  }

  private async drainCleanupTasks(tasks: Promise<unknown>[]): Promise<void> {
    const results = await Promise.allSettled(tasks);
    const errors: unknown[] = [];
    for (const result of results) {
      if (result.status === "rejected") errors.push(result.reason);
    }
    throwAll(errors, "Recurring check cleanup failed");
  }

  private schedule(registered: RegisteredCheck): void {
    const check = registered.definition;
    const schedule = createRecurringCheckSchedule(
      this.brainId,
      check.id,
      check.cadence,
    );
    registered.scheduledJob = this.scheduler.scheduleCron(
      schedule.expression,
      async () => {
        // This run supersedes a previous run still being retried.
        await this.cancelEnqueueRetry(registered);
        try {
          await this.enqueue(check.id);
        } catch (error) {
          this.retryRefusedEnqueue(registered, error);
        }
      },
      { timezone: "UTC" },
    );
  }

  /**
   * Keep a refused scheduled or catch-up run until the queue admits it: the
   * queue refuses an enqueue once another process has held its write lock
   * past the enqueue budget, and no budget bounds how long a stalled commit
   * can hold it.
   * Retries reuse the check's deduplication key, so a run is never queued
   * twice, and end at the next scheduled run, on unregister, and on stop.
   * A check has one at a time: a catch-up and a scheduled run refused
   * together are the same run to the queue.
   */
  private retryRefusedEnqueue(
    registered: RegisteredCheck,
    error: unknown,
  ): void {
    const check = registered.definition;
    if (!this.started || this.checks.get(check.id) !== registered) {
      this.logger.error(`Failed to enqueue recurring check ${check.id}`, error);
      return;
    }
    if (registered.enqueueRetry) return;
    const schedule = createRecurringCheckSchedule(
      this.brainId,
      check.id,
      check.cadence,
    );
    const nextRunAt =
      getPreviousOccurrence(this.currentTime(), schedule).getTime() +
      schedule.periodMs;
    const controller = new AbortController();
    const retry: EnqueueRetry = { controller, settled: Promise.resolve() };
    registered.enqueueRetry = retry;
    retry.settled = retryWithBackoff(() => this.enqueue(check.id), error, {
      firstDelayMs: DEFAULT_RETRY_FIRST_DELAY_MS,
      maxDelayMs: DEFAULT_RETRY_MAX_DELAY_MS,
      giveUpAt: nextRunAt,
      signal: controller.signal,
      clock: this.clock,
      onRetry: (refusal, delayMs) => {
        this.logger.warn(
          `Failed to enqueue recurring check ${check.id}; retrying in ${delayMs}ms`,
          refusal,
        );
      },
    })
      .then(
        (outcome) => {
          if (outcome.kind !== "abandoned") return;
          this.logger.error(
            `Failed to enqueue recurring check ${check.id}; the next scheduled run supersedes it`,
            outcome.error,
          );
        },
        (failure: unknown) => {
          this.logger.error(
            `Retrying recurring check ${check.id} failed`,
            failure,
          );
        },
      )
      .finally(() => {
        if (registered.enqueueRetry === retry) delete registered.enqueueRetry;
      });
  }

  private async cancelEnqueueRetry(registered: RegisteredCheck): Promise<void> {
    const retry = registered.enqueueRetry;
    delete registered.enqueueRetry;
    if (!retry) return;
    retry.controller.abort();
    await retry.settled;
  }

  private async enqueueCatchUpIfNeeded(
    registered: RegisteredCheck,
  ): Promise<void> {
    const check = registered.definition;
    const currentTime = this.currentTime();
    const schedule = createRecurringCheckSchedule(
      this.brainId,
      check.id,
      check.cadence,
    );
    const previousOccurrence = getPreviousOccurrence(currentTime, schedule);
    const lastSuccess = await this.state.get(this.lastSuccessKey(check.id));
    if (
      lastSuccess?.kind === "last-success" &&
      new Date(lastSuccess.at) >= previousOccurrence
    ) {
      return;
    }
    try {
      await this.enqueue(check.id);
    } catch (error) {
      this.retryRefusedEnqueue(registered, error);
    }
  }

  private enqueue(checkId: string): Promise<string> {
    const options: JobOptions = {
      source: "shell",
      metadata: {
        operationType: "data_processing",
        operationTarget: checkId,
        silent: true,
      },
      maxRetries: 3,
      deduplication: "skip",
      deduplicationKey: checkId,
    };
    return this.jobQueue.enqueue({
      type: RECURRING_CHECK_JOB_TYPE,
      data: { checkId },
      options,
    });
  }

  async listOpenAlerts(): Promise<RecurringCheckOpenAlert[]> {
    const records = await this.state.list({ keyPrefix: "alert:" });
    return records
      .flatMap((record) => {
        // flatMap rather than filter+map: the discriminant check narrows
        // `state` for the projection below, which a separate filter callback
        // could not carry across.
        const state = record.value;
        if (state.kind !== "alert" || state.status === "resolved") return [];
        const includeInInbox =
          state.includeInInbox ??
          this.checks.get(state.checkId)?.definition.includeInInbox !== false;
        if (!includeInInbox) return [];
        return [
          {
            id: record.key,
            checkId: state.checkId,
            title: state.alert.title,
            body: state.alert.body,
            observedAt: state.observedAt,
          },
        ];
      })
      .sort(
        (left, right) =>
          left.observedAt.localeCompare(right.observedAt) ||
          left.id.localeCompare(right.id),
      );
  }

  async resolveOpenAlert(itemId: string): Promise<void> {
    await this.alertOperations.run(itemId, async () => {
      const resolved = await this.changeAlert(itemId, (alert) => {
        const includeInInbox =
          alert.includeInInbox ??
          this.checks.get(alert.checkId)?.definition.includeInInbox !== false;
        const status = alertMachine.next(alert.status, "resolve");
        return status && includeInInbox
          ? {
              ...alert,
              status,
              resolvedAt: this.currentTime().toISOString(),
            }
          : undefined;
      });
      if (!resolved) throw new Error("Recurring-check inbox item is not open");
    });
  }

  private async flushPendingAlerts(checkId: string): Promise<unknown[]> {
    const records = await this.state.list({
      keyPrefix: this.alertKeyPrefix(checkId),
    });
    return this.deliverAlerts(records.map(({ key }) => key));
  }

  /**
   * Send each stored alert that is still to be sent. One that cannot be sent
   * stays stored for the next run and does not hold up the others; what
   * stopped it is returned.
   */
  private async deliverAlerts(
    keys: readonly string[],
    signal?: AbortSignal,
  ): Promise<unknown[]> {
    const refusals: unknown[] = [];
    for (const key of keys) {
      signal?.throwIfAborted();
      try {
        await this.alertOperations.run(key, async () => {
          const state = await this.state.get(key);
          if (
            state?.kind === "alert" &&
            alertMachine.can(state.status, "deliver")
          ) {
            await this.deliverStoredAlert(key, state);
          }
        });
      } catch (error) {
        this.logger.warn("Recurring alert could not be delivered", error);
        refusals.push(error);
      }
    }
    return refusals;
  }

  private async suppressPendingAlerts(checkId: string): Promise<void> {
    const records = await this.state.list({
      keyPrefix: this.alertKeyPrefix(checkId),
    });
    for (const record of records) {
      await this.alertOperations.run(record.key, async () => {
        await this.changeAlert(record.key, (alert) => {
          const status = alertMachine.next(alert.status, "suppress");
          return status && { ...alert, status };
        });
      });
    }
  }

  /** Store an alert to be sent, unless its episode is stored already; its key. */
  private async recordAlert(
    checkId: string,
    alert: RecurringAlert,
    options: { deliver: boolean; includeInInbox: boolean },
  ): Promise<string> {
    const parsedAlert = recurringAlertSchema.parse(alert);
    const key = this.alertKey(checkId, parsedAlert.dedupeKey);
    await this.alertOperations.run(key, async () => {
      const prior = await this.state.get(key);
      if (prior?.kind === "alert") {
        const changed = await this.changeAlert(key, (alert) =>
          alert.includeInInbox === options.includeInInbox
            ? undefined
            : { ...alert, includeInInbox: options.includeInInbox },
        );
        if (
          changed?.includeInInbox &&
          alertMachine.can(changed.status, "resolve")
        )
          this.onInboxAlert?.();
        return;
      }

      const pending: StoredAlert = {
        kind: "alert",
        checkId,
        dedupeKey: parsedAlert.dedupeKey,
        status: options.deliver ? "pending" : "suppressed",
        alert: parsedAlert,
        observedAt: this.currentTime().toISOString(),
        includeInInbox: options.includeInInbox,
      };
      await this.state.set(key, pending);
      if (pending.includeInInbox) this.onInboxAlert?.();
    });
    return key;
  }

  private async deliverStoredAlert(
    key: string,
    state: StoredAlert,
  ): Promise<void> {
    const delivered = await this.delivery.deliver(state.alert, {
      idempotencyKey: alertDeliveryKey(key, state.observedAt),
    });
    if (delivered === false) return;
    await this.changeAlert(key, (alert) => {
      const status = alertMachine.next(alert.status, "deliver");
      return (
        status && {
          ...alert,
          status,
          deliveredAt: this.currentTime().toISOString(),
        }
      );
    });
  }

  /**
   * Change a stored alert as it stands now, in whichever process it was last
   * written. Undefined when the change does not apply to it any more.
   */
  private async changeAlert(
    key: string,
    change: (alert: StoredAlert) => StoredAlert | undefined,
  ): Promise<StoredAlert | undefined> {
    let written: StoredAlert | undefined;
    const result = await writeStored(this.state, key, (state) => {
      written = state.kind === "alert" ? change(state) : undefined;
      return written;
    });
    return result.outcome === "written" ? written : undefined;
  }

  private currentTime(): Date {
    return this.clock
      ? new Date(this.clock.currentTimeMillisUnsafe())
      : new Date();
  }

  private lastSuccessKey(checkId: string): string {
    return `run:${computeContentHash(checkId)}`;
  }

  private alertKeyPrefix(checkId: string): string {
    return `alert:${computeContentHash(checkId)}:`;
  }

  private alertKey(checkId: string, dedupeKey: string): string {
    return `${this.alertKeyPrefix(checkId)}${computeContentHash(dedupeKey)}`;
  }
}

/** Throw what went wrong, if anything did: one error as it is, more together. */
function throwAll(errors: readonly unknown[], message: string): void {
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, message);
}

/**
 * The idempotency key of one alert episode's delivery: its stored key and
 * the time the episode was first observed, both durable before any send.
 */
function alertDeliveryKey(alertKey: string, observedAt: string): string {
  return `recurring-alert:${computeContentHash(`${alertKey}\0${observedAt}`)}`;
}

export function createRecurringCheckSchedule(
  brainId: string,
  checkId: string,
  cadence: RecurringCheckCadence,
): RecurringCheckSchedule {
  const periodMs = cadence === "daily" ? DAY_MS : WEEK_MS;
  const periodMinutes = periodMs / 60_000;
  const hash = computeContentHash(`${brainId}\0${checkId}\0${cadence}`);
  const offsetMinutes = Number.parseInt(hash.slice(0, 12), 16) % periodMinutes;
  const minute = offsetMinutes % 60;
  const totalHours = Math.floor(offsetMinutes / 60);
  const hour = totalHours % 24;
  const expression =
    cadence === "daily"
      ? `${minute} ${hour} * * *`
      : `${minute} ${hour} * * ${Math.floor(totalHours / 24)}`;
  return {
    expression,
    offsetMs: offsetMinutes * 60_000,
    periodMs,
    anchorMs: cadence === "daily" ? 0 : FIRST_SUNDAY_UTC_MS,
  };
}

export function getPreviousOccurrence(
  now: Date,
  schedule: RecurringCheckSchedule,
): Date {
  const timestamp = now.getTime();
  const elapsed = timestamp - schedule.anchorMs;
  const periodStart =
    schedule.anchorMs +
    Math.floor(elapsed / schedule.periodMs) * schedule.periodMs;
  let occurrence = periodStart + schedule.offsetMs;
  if (occurrence > timestamp) occurrence -= schedule.periodMs;
  return new Date(occurrence);
}

// A declared plugin is named by its package and local id, such as
// "@scope/package:type". Check ids are hashed before they key any state, so
// the wider form is safe wherever a plain identifier is.
const packageScopedPluginId =
  /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*:[a-z][a-z0-9-]*$/;

function assertValidPluginId(value: string): void {
  if (value.length <= 200 && packageScopedPluginId.test(value)) return;
  assertValidIdentifier(value, "plugin ID");
}

function assertValidIdentifier(value: string, label: string): void {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value)) {
    throw new Error(
      `Invalid recurring-check ${label}: ${value}. Use 1-64 alphanumeric, _, or - characters.`,
    );
  }
}
