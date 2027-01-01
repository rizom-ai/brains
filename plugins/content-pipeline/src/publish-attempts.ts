import type { ClassRuntimeStateStore } from "@brains/sdk/internal/service-runtime";
import type { PublishResult } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { writeStored } from "@brains/utils/write-stored";
import type { PipelineContext } from "./lib/pipeline-context";
import {
  publishAttemptMachine,
  type PublishAttemptState,
} from "./publish-attempt-machine";

const PUBLISH_ATTEMPT_NAMESPACE = "content-pipeline.publish-attempts.v1";

/** How long a publish under way is held for without a sign of life. */
const DEFAULT_LEASE_MS = 30_000;

/** What a provider answers a publish with, as `PublishResult`. */
const publishResultSchema: z.ZodObject<{
  id: z.ZodString;
  url: z.ZodOptional<z.ZodString>;
  metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}> = z.object({
  id: z.string(),
  url: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const publishAttemptSchema: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  startedAt: z.ZodString;
  owner: z.ZodString;
  heldUntil: z.ZodString;
  preparing: z.ZodOptional<z.ZodLiteral<true>>;
  result: z.ZodOptional<typeof publishResultSchema>;
  publishResultIdField: z.ZodOptional<z.ZodString>;
  publishTimestampField: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  startedAt: z.string().datetime(),
  /** The process publishing it: one executor's own id. */
  owner: z.string(),
  /** Until when its owner counts as alive; it moves this on while it is. */
  heldUntil: z.string().datetime(),
  /**
   * Set while its owner prepares the publish, before the provider is
   * called: one whose owner is gone then did not go out. Without it, the
   * provider may have been called.
   */
  preparing: z.literal(true).optional(),
  /** What the provider answered; none while it has not. */
  result: publishResultSchema.optional(),
  /** The fields the entity's type records a publish in. */
  publishResultIdField: z.string().optional(),
  publishTimestampField: z.string().optional(),
});

export type PublishAttempt = z.output<typeof publishAttemptSchema>;

/** How far an attempt got, as its record tells it. */
export function attemptStateOf(attempt: PublishAttempt): PublishAttemptState {
  if (attempt.result) return "sent";
  return attempt.preparing ? "preparing" : "sending";
}

/** What the provider answered an attempt with; none while it has not. */
export function sentResult(attempt: PublishAttempt): PublishResult | undefined {
  if (!attempt.result) return undefined;
  const { id, url, metadata } = attempt.result;
  return {
    id,
    ...(url !== undefined ? { url } : {}),
    ...(metadata !== undefined ? { metadata } : {}),
  };
}

/**
 * How an attempt is held: for how long without a sign of life, by which
 * clock, and what gives the sign. A brain runs more than one process at a
 * time (a redeploy starts the new one beside the old), and the shell offers a
 * plugin no way to ask whether another process is alive, so an attempt
 * carries its owner's lease and the owner moves it on while it publishes.
 */
export interface PublishAttemptLease {
  durationMs: number;
  now(): number;
  /** Run `beat` every `ms` until the returned stop is called. */
  every(ms: number, beat: () => Promise<void>): () => void;
}

const DEFAULT_LEASE: PublishAttemptLease = {
  durationMs: DEFAULT_LEASE_MS,
  now: () => Date.now(),
  every: (ms, beat) => {
    const timer = setInterval(() => void beat(), ms);
    // A publish under way does not keep a stopping process alive.
    timer.unref();
    return (): void => clearInterval(timer);
  },
};

/**
 * The publishes under way, kept in runtime state so that one the brain could
 * not finish recording is never sent a second time. A provider call cannot be
 * taken back, so the attempt is written before the publish is prepared, and
 * so before two overlapping publishes could both call it, and removed once
 * the entity says published: an attempt whose owner is gone did not go out if
 * it was preparing, may have if it has no result, and did if it has one.
 */
export class PublishAttempts {
  private readonly store: ClassRuntimeStateStore<PublishAttempt>;
  private readonly lease: PublishAttemptLease;
  private readonly owner = crypto.randomUUID();
  /** The attempts this process is working on now, by key. */
  private readonly underWay = new Set<string>();

  constructor(
    context: Pick<PipelineContext, "runtimeState">,
    lease: PublishAttemptLease = DEFAULT_LEASE,
  ) {
    this.lease = lease;
    this.store = context.runtimeState.scoped({
      namespace: PUBLISH_ATTEMPT_NAMESPACE,
      schema: publishAttemptSchema,
    });
  }

  async get(
    entityType: string,
    entityId: string,
  ): Promise<PublishAttempt | undefined> {
    return (
      (await this.store.get(attemptKey(entityType, entityId))) ?? undefined
    );
  }

  async list(): Promise<PublishAttempt[]> {
    return (await this.store.list()).map((record) => record.value);
  }

  /**
   * Whether the attempt's owner is still on it. This process knows its own
   * attempts; another's is alive for as long as it keeps its lease.
   */
  isUnderWay(attempt: PublishAttempt): boolean {
    if (attempt.owner === this.owner) {
      return this.underWay.has(
        attemptKey(attempt.entityType, attempt.entityId),
      );
    }
    return Date.parse(attempt.heldUntil) > this.lease.now();
  }

  /**
   * Before the publish is prepared; none when one is on record already, or
   * when `stale` (one whose owner stopped while preparing) is no longer
   * what is on record. The attempt is held, and kept alive, until `release`
   * is called; it says preparing until `sending`.
   */
  async begin(
    attempt: Omit<
      PublishAttempt,
      "startedAt" | "result" | "owner" | "heldUntil" | "preparing"
    >,
    stale?: PublishAttempt,
  ): Promise<{ attempt: PublishAttempt; release: () => void } | undefined> {
    const key = attemptKey(attempt.entityType, attempt.entityId);
    const started: PublishAttempt = {
      ...attempt,
      owner: this.owner,
      startedAt: new Date(this.lease.now()).toISOString(),
      heldUntil: this.heldUntil(),
      preparing: true,
    };
    if (stale && !publishAttemptMachine.can(attemptStateOf(stale), "takeOver"))
      return undefined;
    const taken = stale
      ? await this.store.compareAndSet(key, stale, started)
      : await this.store.setIfNotExists(key, started);
    if (!taken) return undefined;
    this.underWay.add(key);
    const stop = this.lease.every(this.lease.durationMs / 3, async () => {
      const current = await this.store.get(key);
      if (current?.owner !== this.owner) return;
      // Only over what was read: the provider's answer may land meanwhile.
      await this.store.compareAndSet(key, current, {
        ...current,
        heldUntil: this.heldUntil(),
      });
    });
    return {
      attempt: started,
      release: (): void => {
        stop();
        this.underWay.delete(key);
      },
    };
  }

  /**
   * Right before the provider is called: the attempt, no longer preparing,
   * as now on record. None when it is no longer this one's, as when its
   * lease lapsed and another process took it over: then it is not sent.
   */
  async sending(attempt: PublishAttempt): Promise<PublishAttempt | undefined> {
    const written = await writeStored(
      this.store,
      attemptKey(attempt.entityType, attempt.entityId),
      (current) => {
        if (
          !this.isSame(current, attempt) ||
          !publishAttemptMachine.can(attemptStateOf(current), "send")
        )
          return undefined;
        const { preparing: _preparing, ...rest } = current;
        return { ...rest, heldUntil: this.heldUntil() };
      },
    );
    return written.outcome === "written" ? written.value : undefined;
  }

  /** A publish that will not be sent after all lets go of its entry. */
  async abandon(attempt: PublishAttempt): Promise<void> {
    await this.finish(attempt, "abandon");
  }

  /** Whether the provider's answer was saved for this attempt, not a later one. */
  async sent(attempt: PublishAttempt, result: PublishResult): Promise<boolean> {
    const key = attemptKey(attempt.entityType, attempt.entityId);
    publishAttemptMachine.take(attemptStateOf(attempt), "answer");
    const answered: PublishAttempt = {
      ...attempt,
      heldUntil: this.heldUntil(),
      result,
    };
    const written = await writeStored(this.store, key, (current) =>
      this.isSame(current, attempt) ? answered : undefined,
    );
    // Another process gave this one up for gone and settled it. The answer
    // is on record again, unless a later attempt is.
    if (written.outcome === "gone")
      return this.store.setIfNotExists(key, answered);
    return written.outcome === "written";
  }

  /** Once the entity says published, or the provider refused. */
  async clear(attempt: PublishAttempt): Promise<void> {
    await this.finish(attempt, "end");
  }

  /** End this process's own attempt, as it now stands. */
  private async finish(
    attempt: PublishAttempt,
    step: "abandon" | "end",
  ): Promise<void> {
    const current = await this.get(attempt.entityType, attempt.entityId);
    if (
      !current ||
      !this.isSame(current, attempt) ||
      !publishAttemptMachine.can(attemptStateOf(current), step)
    )
      return;
    // A beat may move its lease on meanwhile: then read it again.
    if (!(await this.remove(current))) await this.finish(attempt, step);
  }

  /**
   * Take an attempt off the record while it is still `current`, and never a
   * later one of the same entry: it is held first, and deleted only then.
   */
  async remove(current: PublishAttempt): Promise<boolean> {
    const key = attemptKey(current.entityType, current.entityId);
    const alreadyHeld = this.underWay.has(key);
    this.underWay.add(key);
    try {
      const held = await this.store.compareAndSet(key, current, {
        ...current,
        owner: this.owner,
        heldUntil: this.heldUntil(),
      });
      if (held) await this.store.delete(key);
      return held;
    } finally {
      if (!alreadyHeld) this.underWay.delete(key);
    }
  }

  /** Whether `current` is the very attempt this process began. */
  private isSame(current: PublishAttempt, attempt: PublishAttempt): boolean {
    return (
      current.owner === this.owner && current.startedAt === attempt.startedAt
    );
  }

  private heldUntil(): string {
    return new Date(this.lease.now() + this.lease.durationMs).toISOString();
  }
}

function attemptKey(entityType: string, entityId: string): string {
  return `${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}
