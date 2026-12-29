import type { ToolContext } from "@brains/mcp-service";
import {
  brainsBehind,
  isVisibleWithinScope,
  noteEntryRead,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import { outsidePeerContent } from "@brains/operation-context";
import { receivedText, type ReceivedRecord } from "@brains/plugins";
import { matchingSections } from "./search-excerpt";
import type { SystemServices } from "./types";

/** A record as its readers see it. It says who reads it here in place of its
 * own visibility: "restricted" made the model withhold it from its readers. */
export interface GroupRecord extends Omit<BaseEntity, "visibility"> {
  sharedWith: string;
}

type Services = Pick<SystemServices, "entityService" | "groupRecords">;

/**
 * The records shared with the group whose room this is, beyond what the room
 * may read anyway. As their readers see them in Studio: the title, declared
 * fields and body, named by the grant and not by the record's id. Whoever
 * hands over what one says notes that it was read.
 */
export function groupRecordsHere(
  services: Services,
  context: ToolContext,
  entityType?: string,
  includeHistory = false,
): Promise<GroupRecord[]> {
  return outsidePeerContent(() =>
    readGroupRecords(services, context, entityType, includeHistory),
  );
}

async function readGroupRecords(
  { entityService, groupRecords }: Services,
  context: ToolContext,
  entityType?: string,
  includeHistory = false,
): Promise<GroupRecord[]> {
  const { readerGroupId } = context;
  if (!readerGroupId) return [];
  const scope = permissionToVisibilityScope(context.userPermissionLevel);
  const records = (await groupRecords(readerGroupId)).filter(
    ({ entity }) =>
      (entityType === undefined || entity.entityType === entityType) &&
      !isVisibleWithinScope(entity.visibility, scope) &&
      (includeHistory || (!entity.frozen && !isSuperseded(entity))),
  );
  return Promise.all(records.map((record) => asRead(entityService, record)));
}

function isSuperseded(entity: BaseEntity): boolean {
  return (
    entity.metadata["superseded"] === true ||
    entity.metadata["status"] === "superseded"
  );
}

async function asRead(
  entityService: Services["entityService"],
  record: ReceivedRecord,
): Promise<GroupRecord> {
  const { grantId, entity, view } = record;
  const { entityType, contentHash, created, updated } = entity;
  const fromBrains = brainsBehind(entity);
  return {
    id: grantId,
    entityType,
    sharedWith: "the group in this conversation",
    contentHash,
    created,
    updated,
    ...(fromBrains.length > 0 && { fromBrains }),
    content: await receivedText(entityService, record),
    ...(entity.frozen && { frozen: true }),
    // A grant to the original never grants the replacement or its address.
    metadata: {
      ...(view.title && { title: view.title }),
      ...(isSuperseded(entity) && { superseded: true }),
    },
  };
}

/** The same records, by how well they answer the query. */
export async function searchGroupRecords(
  services: Services,
  context: ToolContext,
  query: string,
  entityType?: string,
  includeHistory = false,
): Promise<{ entity: GroupRecord; score: number }[]> {
  const records = await groupRecordsHere(
    services,
    context,
    entityType,
    includeHistory,
  );
  if (records.length === 0) return [];
  const stillShared = async (): Promise<boolean> => {
    const now = await groupRecordsHere(
      services,
      context,
      entityType,
      includeHistory,
    );
    return records.every(({ id, contentHash }) =>
      now.some((one) => one.id === id && one.contentHash === contentHash),
    );
  };
  const scores = await services.entityService.textSimilarity(
    query,
    records.map(({ content, metadata }) => ({
      ...(typeof metadata["title"] === "string" && {
        title: metadata["title"],
      }),
      content: content || String(metadata["title"] ?? ""),
    })),
    context.signal ?? new AbortController().signal,
    stillShared,
  );
  if (!scores || !(await stillShared())) return [];
  return records.map((entity, index) => ({
    entity,
    score: scores[index] ?? 0,
  }));
}

/** A group record as a search hit: whole when short, else what matches. */
export function groupHit(
  { entity, score }: { entity: GroupRecord; score?: number },
  query: string,
  excerptChars: number,
): Record<string, unknown> {
  noteEntryRead(entity);
  const scored = score === undefined ? {} : { score };
  const { content, ...withoutContent } = entity;
  return content.length <= excerptChars
    ? { ...scored, entity }
    : {
        ...scored,
        entity: withoutContent,
        excerpt: matchingSections(content, query, excerptChars),
        excerpted: true,
      };
}
