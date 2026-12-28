import {
  generateFromSourcesContract,
  type GenerateFromSourcesResponse,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import { refineTargetOf } from "./editor-refine";

// Never replay a job envelope or reuse its authority. Only a recent Studio
// Refine still has a full request we know how to put through the normal gate.
const refinement = z.object({
  entityId: z.string(),
  authority: z.object({
    actor: z.object({ kind: z.literal("user"), userId: z.string() }),
    principalId: z.string(),
  }),
  source: z.object({ entityType: z.literal("note"), ids: z.array(z.string()) }),
  input: z.strictObject({
    sourceEntityType: z.literal("note"),
    sourceEntityId: z.string(),
    sourceEntityIds: z.array(z.string().min(1)).min(1).max(51),
    prompt: z.string().min(1).max(2000),
  }),
});
type Failure = Extract<
  Awaited<ReturnType<StudioContext["reviewArtifact"]>>,
  { kind: "failed" }
>;
type Jobs = Awaited<ReturnType<StudioContext["recentRefinements"]>>;
export interface RetryInput {
  jobId: string;
  ids: string[];
  prompt: string;
}

export function originalRefinement(
  review: Failure,
  access: StudioRequestAccess,
  jobs: Jobs,
): RetryInput | undefined {
  if (review.entity.entityType !== "refined-note") return undefined;
  const matches: RetryInput[] = [];
  for (const job of jobs) {
    if (
      job.type !== "refined-note:generation" ||
      job.status !== "failed" ||
      job.createdAt < Date.parse(review.entity.created) ||
      job.createdAt > review.failedAt
    )
      continue;
    const actor = job.metadata.requestedByActor;
    if (
      job.metadata.requestedByInterface !== "studio" ||
      actor?.kind !== "user" ||
      actor.userId !== access.actor.userId ||
      job.metadata.fromBrains?.length
    )
      continue;
    let raw: unknown;
    try {
      raw = JSON.parse(job.data);
    } catch {
      continue;
    }
    const parsed = refinement.safeParse(raw);
    if (!parsed.success || parsed.data.entityId !== review.entity.id) continue;
    const { authority, source, input } = parsed.data;
    const { sourceEntityId, sourceEntityIds, prompt } = input;
    if (
      authority.actor.userId !== actor.userId ||
      authority.principalId !== access.principal.userId ||
      source.ids.length !== sourceEntityIds.length ||
      !source.ids.every((id, i) => id === sourceEntityIds[i])
    )
      continue;
    // Refine uses the first source's slug. A deduplicated id could target a
    // different failed entry on retry; never offer it.
    if (
      sourceEntityIds[0] !== sourceEntityId ||
      truncateSlug(slugify(sourceEntityId), 100) !== review.entity.id
    )
      continue;
    matches.push({ jobId: job.id, ids: sourceEntityIds, prompt });
  }
  return matches.length === 1 ? matches[0] : undefined;
}

export async function canRetryRefine(
  context: StudioContext,
  access: StudioRequestAccess,
  input: RetryInput,
): Promise<boolean> {
  if (
    (await refineTargetOf(context, "note", access))?.entityType !==
    "refined-note"
  )
    return false;
  for (const id of input.ids) {
    const note = await context.entityService.getEntityRaw({
      entityType: "note",
      id,
      source: true,
      visibilityScope: access.visibilityScope,
    });
    if (note?.id !== id || note.frozen || note.metadata["superseded"])
      return false;
  }
  return true;
}

export async function retryRefine(
  context: StudioContext,
  access: StudioRequestAccess,
  input: RetryInput,
  failure: Failure,
  approval?: Record<string, unknown>,
): Promise<GenerateFromSourcesResponse | undefined> {
  if (!(await canRetryRefine(context, access, input))) return undefined;
  const response = await context.messaging.request(
    generateFromSourcesContract,
    {
      entityType: "refined-note",
      source: { entityType: "note", entityIds: input.ids },
      prompt: input.prompt,
      actor: access.actor,
      interfaceType: "studio",
      userPermissionLevel: access.permissionLevel,
      reviewedFailure: { id: failure.entity.id, proof: failure.proof },
      ...(approval && { approval }),
    },
  );
  return response.status === "answered" ? response.data : undefined;
}
