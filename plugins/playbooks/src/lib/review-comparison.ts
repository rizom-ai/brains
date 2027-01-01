import {
  actionItemParts,
  actionItemSchema,
  actionItemStatusSchema,
  isActionItemRevision,
} from "@brains/action-items";
import type { AssistantTurn, ContentVisibility } from "@brains/contracts";
import { opportunityStatusSchema } from "@brains/opportunity-pipeline";
import {
  internalFullScope,
  permissionToVisibilityScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { PlaybookRun } from "../run-store";

const opportunity = z.object({
  status: opportunityStatusSchema,
  deadline: z.iso.date().optional(),
  decisionBy: z.iso.date().optional(),
});
interface Plan {
  status: z.output<
    typeof actionItemStatusSchema | typeof opportunityStatusSchema
  >;
  dueDate?: string | undefined;
  deadline?: string | undefined;
  decisionBy?: string | undefined;
}
const plan: z.ZodType<Plan> = z.object({
  status: z.union([actionItemStatusSchema, opportunityStatusSchema]),
  dueDate: z.iso.date().optional(),
  deadline: opportunity.shape.deadline,
  decisionBy: opportunity.shape.decisionBy,
});
const recordRef = z.object({
  entityType: z.enum(["action-item", "opportunity"]),
  entityId: z.string().min(1),
});
interface RecordRef {
  entityType: "action-item" | "opportunity";
  entityId: string;
}
type Observation = RecordRef & {
  plan: Plan;
  owner?: string | undefined;
  notes?: string | undefined;
};
const observation: z.ZodType<Observation> = recordRef.extend({
  plan,
  owner: z.string().optional(),
  notes: z.string().optional(),
});
const fields = ["status", "dueDate", "deadline", "decisionBy"] as const;
type ChangedField = keyof Plan | "owner" | "notes";
export interface ReviewComparison {
  completedAt: string;
  records: (RecordRef & { before: Plan; now: Plan; changed: ChangedField[] })[];
}
export const reviewComparisonSchema: z.ZodType<ReviewComparison> = z.object({
  completedAt: z.iso.datetime(),
  records: z.array(
    recordRef.extend({
      before: plan,
      now: plan,
      changed: z.array(z.enum([...fields, "owner", "notes"])),
    }),
  ),
});

interface ReviewDefinition {
  intent: string;
  listTool: string;
  record: RecordRef["entityType"];
  progressExample: string;
  /** What its guide asks of an answer after the review, when it is unread. */
  followUp?: string;
}

const MAX_RECORDS = 12;

/** Only exact reads count. The comparison never stores record text, people, or advice. */
export class ReviewComparisonReader {
  private readonly runtime: ServiceRuntime;

  readonly definitions: ReadonlyMap<string, ReviewDefinition>;

  constructor(
    runtime: ServiceRuntime,
    definitions: ReadonlyMap<string, ReviewDefinition>,
  ) {
    this.runtime = runtime;
    this.definitions = definitions;
  }

  private async read(
    entityType: Observation["entityType"],
    entityId: string,
    visibilityScope: ContentVisibility,
    revision?: string,
  ): Promise<Observation | undefined> {
    try {
      const entity = await this.runtime.entityReads.getEntity({
        entityType,
        id: entityId,
        visibilityScope,
      });
      if (!entity) return undefined;
      if (entityType === "opportunity") {
        if (revision && entity.contentHash !== revision) return undefined;
        const data = opportunity.safeParse(entity.metadata).data;
        return data && { entityType, entityId, plan: data };
      }
      // The Board names a card's version its own way, without the column.
      const item = actionItemSchema.safeParse(entity).data;
      if (!item || (revision && !isActionItemRevision(item, revision)))
        return undefined;
      const { assignedTo, status, dueDate } = item.metadata;
      const owners = (assignedTo ?? [])
        .map(({ id, name }) => id ?? name)
        .sort();
      return {
        entityType,
        entityId,
        plan: { status, ...(dueDate ? { dueDate } : {}) },
        owner: computeContentHash(JSON.stringify(owners)),
        notes: computeContentHash(actionItemParts(item.content).notes ?? ""),
      };
    } catch {
      // A missing source cannot prove a change and must not block the review.
      this.runtime.logger.warn("Could not compare a reviewed record", {
        entityType,
      });
      return undefined;
    }
  }

  async capture(
    playbookId: string,
    reads: AssistantTurn["retrieved"],
  ): Promise<Observation[]> {
    const type = this.definitions.get(playbookId)?.record;
    if (!type) return [];
    const refs = reads
      .filter((ref) => ref.entityType === type && ref.revision)
      .slice(0, MAX_RECORDS);
    const scope = internalFullScope(
      "verify the exact revision opened in this review",
    );
    const rows = await Promise.all(
      refs.map((ref) => this.read(type, ref.entityId, scope, ref.revision)),
    );
    return rows.filter((row) => row !== undefined);
  }

  /** A changed record can be absent from the live queue (for example, Done). */
  guidance(comparison: ReviewComparison): string {
    const changed = comparison.records.find((row) => row.changed.length);
    const open =
      changed?.entityType === "action-item" &&
      this.runtime.hasPlugin("action-board")
        ? "action-board_list with card set to the entityId"
        : "system_get with its entityType and id set to the entityId";
    return [
      "Read the live sources.",
      ...(changed
        ? [
            `Before answering, reopen every changed record with ${open}, even if it is Done or no longer in the queue. The comparison is not a detail read.`,
          ]
        : []),
      "Lead with what changed and what remains outstanding. Compare only the records in sinceLastReview. Don't count earlier changes twice, infer completion from absence or turn advice into decisions. If no decision remains, say why.",
      "Deliver the review in your reply, not a progress report. Don't send an event to record the answer.",
    ].join(" ");
  }

  async compare(previous: PlaybookRun): Promise<ReviewComparison | undefined> {
    const type = this.definitions.get(previous.playbookId)?.record;
    const call = this.runtime.toolCall();
    if (
      !type ||
      !previous.completedAt ||
      call?.userPermissionLevel !== "admin" ||
      call.conversationId !== previous.conversationId
    )
      return undefined;
    const scope = permissionToVisibilityScope(call.userPermissionLevel);
    const proof = previous.evidence.at(-1);
    const prior =
      proof?.kind === "assistant_reply"
        ? z.array(observation).max(MAX_RECORDS).safeParse(proof.data["review"])
            .data
        : undefined;
    const rows = await Promise.all(
      (prior ?? []).map(async (then) => {
        if (then.entityType !== type) return undefined;
        const current = await this.read(type, then.entityId, scope);
        if (!current) return undefined;
        const changed: ChangedField[] = fields.filter(
          (field) => then.plan[field] !== current.plan[field],
        );
        if (current.owner !== then.owner) changed.push("owner");
        if (current.notes !== then.notes) changed.push("notes");
        return {
          entityType: type,
          entityId: then.entityId,
          before: then.plan,
          now: current.plan,
          changed,
        };
      }),
    );
    return {
      completedAt: previous.completedAt,
      records: rows
        .filter((row) => row !== undefined)
        .sort((a, b) => b.changed.length - a.changed.length),
    };
  }
}
