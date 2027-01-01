/** Typed references a turn leaves for follow-ups: saved and read entities and agent contacts. */
import type { AssistantTurn } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { entityTitle, metadataString } from "./entity-citation";
import { definedFields } from "@brains/utils/strip-undefined";
import type { ToolResultData } from "./agent-types";
import { listToolDataSchema } from "./tool-data-schemas";

/** A save of several files, one entry per saved entity. */
const savedItemsDataSchema = z.object({
  items: z.array(
    z.looseObject({
      entityId: z.string().min(1),
      entityType: z.string().min(1),
      title: z.string().optional(),
      status: z.string().optional(),
    }),
  ),
});

/** The entities a save of several files created, each as its own tool data. */
export function savedItems(data: unknown): Array<Record<string, unknown>> {
  const parsed = savedItemsDataSchema.safeParse(data);
  return parsed.success ? parsed.data.items : [];
}

const entityRefDataSchema = z.object({
  entityId: z.string().min(1).optional(),
  updated: z.string().min(1).optional(),
  deleted: z.string().min(1).optional(),
  status: z.string().optional(),
});
/** Treat a blank string as absent, as an omitted field. */
function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === "" ? undefined : value;
}

const entityRefArgsSchema = z.object({
  entityType: z.string().optional(),
  id: z.string().optional(),
  title: z.string().optional(),
});

export const entityMemoryRefSchema: z.ZodObject<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodString;
  operation: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<z.ZodString>;
  listIndex: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  entityType: z.string().min(1).optional(),
  entityId: z.string().min(1),
  operation: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  status: z.string().min(1).optional(),
  listIndex: z.number().int().positive().optional(),
});

export type EntityMemoryRef = z.infer<typeof entityMemoryRefSchema>;

export const agentContactCandidateSchema: z.ZodObject<{
  source: z.ZodObject<{
    kind: z.ZodLiteral<"url">;
    url: z.ZodString;
  }>;
}> = z.object({
  source: z.object({
    kind: z.literal("url"),
    url: z.string().min(1),
  }),
});

export type AgentContactCandidate = z.infer<typeof agentContactCandidateSchema>;

const a2aCallArgsSchema = z.object({
  agent: z.string().min(1),
});

const agentContactCandidateDataSchema = z.object({
  agentContactCandidate: agentContactCandidateSchema,
});

export function buildAgentContactCandidates(
  toolResults: ToolResultData[],
): AgentContactCandidate[] {
  const seen = new Set<string>();
  const candidates: AgentContactCandidate[] = [];
  for (const tr of toolResults) {
    if (tr.toolName !== "agent_call") continue;

    const dataCandidate = agentContactCandidateDataSchema.safeParse(tr.data);
    if (dataCandidate.success) {
      const { url } = dataCandidate.data.agentContactCandidate.source;
      if (seen.has(url)) continue;
      seen.add(url);
      candidates.push(dataCandidate.data.agentContactCandidate);
      continue;
    }

    if (
      tr.error?.code !== "agent_not_saved" &&
      tr.error?.code !== "agent_card_unavailable"
    )
      continue;
    const args = a2aCallArgsSchema.safeParse(tr.args ?? {});
    if (!args.success) continue;
    const url = args.data.agent;
    if (seen.has(url)) continue;
    seen.add(url);
    candidates.push({ source: { kind: "url", url } });
  }
  return candidates;
}

export function buildAgentContactCandidateContext(
  candidates: AgentContactCandidate[],
): string {
  if (candidates.length === 0) return "";
  const lines = candidates.map(
    (candidate) =>
      `- agent_connect candidate args: { source: { kind: "url", url: "${candidate.source.url}" } }`,
  );
  return `\n\nInternal agent contact candidates from previous assistant turns for follow-up resolution. These are typed runtime candidates, not visible user text. If the user confirms saving/adding/connecting one of these contacts, call agent_connect without confirmed using the exact candidate args. Do not auto-save from an agent_call; saving/connecting is explicit through agent_connect.\n${lines.join("\n")}`;
}

/**
 * Extract structured entity references from tool results so follow-up turns can
 * resolve phrases like "that post" without searching. These refs are stored in
 * message metadata, never appended to user-visible assistant text.
 */
export function buildEntityMemoryRefs(
  toolResults: ToolResultData[],
): EntityMemoryRef[] {
  const seen = new Set<string>();
  const refs: EntityMemoryRef[] = [];
  for (const tr of toolResults) {
    const items = savedItemsDataSchema.safeParse(tr.data);
    if (items.success) {
      for (const item of items.data.items) {
        if (seen.has(item.entityId)) continue;
        seen.add(item.entityId);
        refs.push({
          entityType: item.entityType,
          entityId: item.entityId,
          operation: "created",
          ...definedFields({
            title: nonEmpty(item.title),
            status: nonEmpty(item.status),
          }),
        });
      }
      continue;
    }
    const data = entityRefDataSchema.safeParse(tr.data);
    const entityId = data.success
      ? (data.data.entityId ?? data.data.updated ?? data.data.deleted)
      : undefined;
    if (data.success && entityId !== undefined) {
      const { status } = data.data;
      if (seen.has(entityId)) continue;
      seen.add(entityId);

      const args = entityRefArgsSchema.safeParse(tr.args ?? {});
      const entityType = args.success ? args.data.entityType : undefined;
      const title = args.success ? args.data.title : undefined;
      const operation = data.data.updated
        ? "updated"
        : data.data.deleted
          ? "deleted"
          : "created";
      refs.push({
        entityId,
        operation,
        ...definedFields({
          entityType: nonEmpty(entityType),
          title: nonEmpty(title),
          status: nonEmpty(status),
        }),
      });
      continue;
    }

    if (tr.toolName !== "system_list") continue;
    const listData = listToolDataSchema.safeParse(tr.data);
    if (!listData.success) continue;
    for (const entity of listData.data.entities) {
      if (seen.has(entity.id)) continue;
      seen.add(entity.id);
      const title = entityTitle(entity);
      const status = metadataString(entity.metadata, "status");
      refs.push({
        entityType: entity.entityType,
        entityId: entity.id,
        operation: "listed",
        listIndex: refs.filter((ref) => ref.operation === "listed").length + 1,
        ...definedFields({
          title: title !== entity.id ? title : undefined,
          status,
        }),
      });
    }
  }
  return refs;
}

export function buildEntityMemoryContext(refs: EntityMemoryRef[]): string {
  if (refs.length === 0) return "";
  const lines = refs.map((ref) => {
    const details = [
      ref.entityType !== undefined
        ? `entityType: ${ref.entityType}`
        : undefined,
      `entityId: ${ref.entityId}`,
      ref.operation !== undefined ? `operation: ${ref.operation}` : undefined,
      ref.listIndex !== undefined ? `item ${ref.listIndex}` : undefined,
      ref.title !== undefined ? `title: ${ref.title}` : undefined,
      ref.status !== undefined ? `status: ${ref.status}` : undefined,
    ].filter(
      (value): value is string => value !== undefined && value.length > 0,
    );
    return `- ${details.join("; ")}`;
  });
  return `\n\nInternal entity refs from previous assistant turns for follow-up resolution. These are typed runtime references, not visible user text. Use the canonical entityId when a follow-up refers to the same item (for example “it”, “that”, “that post”, “the draft”, “publish it”, or “a cover image to go with that”). Do not derive or rewrite IDs from titles; copy the exact entityId value from the matching ref. A ref with operation created and status generating/draft is already a valid target for follow-up operations such as cover-image generation; do not ask the user for its slug again.\n${lines.join("\n")}`;
}

const readEntitySchema = z.object({
  id: z.string().min(1),
  entityType: z.string().min(1),
});
const getReadSchema = z.object({
  entity: readEntitySchema.extend({ contentHash: z.string().optional() }),
});
/** Lists that also open one record whole, and the type they open. */
const OPENED_BY_LIST: ReadonlyMap<string, string> = new Map([
  ["action-board_list", "action-item"],
  ["opportunity-agenda_list", "opportunity"],
]);
const openedReadSchema = z.object({
  open: z.object({ id: z.string().min(1), revision: z.string().min(1) }),
});
const searchReadSchema = z.object({
  results: z.array(z.object({ entity: readEntitySchema })),
});

/** Entities a turn's reads actually returned, once each, in read order. */
export function buildRetrievedEntityRefs(
  toolResults: ToolResultData[],
): AssistantTurn["retrieved"] {
  const refs = new Map<string, AssistantTurn["retrieved"][number]>();
  const remember = (
    entityType: string,
    entityId: string,
    revision?: string,
  ): void => {
    const key = `${entityType}/${entityId}`;
    if (revision || !refs.has(key))
      refs.set(key, {
        entityType,
        entityId,
        ...(revision ? { revision } : {}),
      });
  };
  for (const result of toolResults) {
    if (result.error) continue;
    const openedType = OPENED_BY_LIST.get(result.toolName);
    if (openedType) {
      const open = openedReadSchema.safeParse(result.data).data?.open;
      if (open) remember(openedType, open.id, open.revision);
    } else if (result.toolName === "system_get") {
      const entity = getReadSchema.safeParse(result.data).data?.entity;
      if (entity) remember(entity.entityType, entity.id, entity.contentHash);
    } else if (result.toolName === "system_search") {
      const hits = searchReadSchema.safeParse(result.data).data?.results;
      for (const { entity } of hits ?? [])
        remember(entity.entityType, entity.id);
    }
  }
  return [...refs.values()].slice(0, 50);
}
