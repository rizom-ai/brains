import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { PublishAttempts } from "./publish-attempts";

export const QUEUE_STATE_NAMESPACE = "content-pipeline.queue.v1";

const publication: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
}> = z.object({ entityType: z.string().min(1), entityId: z.string().min(1) });
type Publication = z.output<typeof publication>;

/** Only on the verified offline copy. The two sources of queue membership
 * can disagree at capture. Neither a missing attempt nor an expired lease
 * proves that the provider did not accept the publication after capture. */
export async function holdRestoredPublications(
  state: ClassRuntimeState,
  queued: Iterable<Publication>,
): Promise<void> {
  const holds = publicationHolds(state);
  const queue = state.scoped({
    namespace: QUEUE_STATE_NAMESPACE,
    schema: publication,
  });
  const candidates = new Map<string, Publication>();
  const add = ({ entityType, entityId }: Publication): void => {
    candidates.set(recordKey(entityType, entityId), { entityType, entityId });
  };
  for (const entity of queued) add(publication.parse(entity));
  for (const row of await queue.list()) add(row.value);
  const attempts = new PublishAttempts({ runtimeState: state });
  // Even a known receipt must never enter the send queue. The executor's
  // independent settlement pass records the answer without a provider call.
  for (const attempt of await attempts.list()) add(attempt);
  for (const [key, value] of candidates) await holds.set(key, value);
}

export function publicationHolds(
  state: ClassRuntimeState,
): ClassRuntimeStateStore<Publication> {
  return state.scoped({
    namespace: "content-pipeline.restore-holds.v1",
    schema: publication,
  });
}

export function recordKey(entityType: string, entityId: string): string {
  return `${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}
