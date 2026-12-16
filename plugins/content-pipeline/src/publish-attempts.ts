import type { ClassRuntimeStateStore } from "@brains/sdk/internal/service-runtime";
import type { PublishResult } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { PipelineContext } from "./lib/pipeline-context";

const PUBLISH_ATTEMPT_NAMESPACE = "content-pipeline.publish-attempts.v1";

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
  result: z.ZodOptional<typeof publishResultSchema>;
  publishResultIdField: z.ZodOptional<z.ZodString>;
  publishTimestampField: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  startedAt: z.string().datetime(),
  /** What the provider answered; none while it has not. */
  result: publishResultSchema.optional(),
  /** The fields the entity's type records a publish in. */
  publishResultIdField: z.string().optional(),
  publishTimestampField: z.string().optional(),
});

export type PublishAttempt = z.output<typeof publishAttemptSchema>;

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
 * The publishes under way, kept in runtime state so that one the brain could
 * not finish recording is never sent a second time. A provider call cannot be
 * taken back, so the attempt is written before it and removed once the entity
 * says published: an attempt found without a result may have gone out, and
 * one found with a result did.
 */
export class PublishAttempts {
  private readonly store: ClassRuntimeStateStore<PublishAttempt>;

  constructor(context: Pick<PipelineContext, "runtimeState">) {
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

  /** Before the provider is called; none when one is under way already. */
  async begin(
    attempt: Omit<PublishAttempt, "startedAt" | "result">,
  ): Promise<PublishAttempt | undefined> {
    const started = { ...attempt, startedAt: new Date().toISOString() };
    const began = await this.store.setIfNotExists(
      attemptKey(attempt.entityType, attempt.entityId),
      started,
    );
    return began ? started : undefined;
  }

  /** As soon as the provider has answered. */
  async sent(attempt: PublishAttempt, result: PublishResult): Promise<void> {
    await this.store.set(attemptKey(attempt.entityType, attempt.entityId), {
      ...attempt,
      result,
    });
  }

  /** Once the entity says published, or the provider refused. */
  async clear(entityType: string, entityId: string): Promise<void> {
    await this.store.delete(attemptKey(entityType, entityId));
  }
}

function attemptKey(entityType: string, entityId: string): string {
  return `${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}
