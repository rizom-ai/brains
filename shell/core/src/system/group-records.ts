import type { ToolContext } from "@brains/mcp-service";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import { receivedText, type ReceivedRecord } from "@brains/plugins";
import type { SystemServices } from "./types";

type Services = Pick<SystemServices, "entityService" | "groupRecords">;

/**
 * The records shared with the group whose room this is, beyond what the room
 * may read anyway. As their readers see them in Studio: the title, declared
 * fields and body, named by the grant and not by the record's id.
 */
export async function groupRecordsHere(
  { entityService, groupRecords }: Services,
  context: ToolContext,
  entityType?: string,
): Promise<BaseEntity[]> {
  const { readerGroupId } = context;
  if (!readerGroupId) return [];
  const scope = permissionToVisibilityScope(context.userPermissionLevel);
  const records = (await groupRecords(readerGroupId)).filter(
    ({ entity }) =>
      (entityType === undefined || entity.entityType === entityType) &&
      !isVisibleWithinScope(entity.visibility, scope),
  );
  return Promise.all(records.map((record) => asRead(entityService, record)));
}

async function asRead(
  entityService: Services["entityService"],
  record: ReceivedRecord,
): Promise<BaseEntity> {
  const { grantId, entity, view } = record;
  const { entityType, visibility, contentHash, created, updated } = entity;
  return {
    id: grantId,
    entityType,
    visibility,
    contentHash,
    created,
    updated,
    content: await receivedText(entityService, record),
    metadata: { ...(view.title && { title: view.title }) },
  };
}

/** The same records, by how well they answer the query. */
export async function searchGroupRecords(
  services: Services,
  context: ToolContext,
  query: string,
  entityType?: string,
): Promise<{ entity: BaseEntity; score: number }[]> {
  const records = await groupRecordsHere(services, context, entityType);
  if (records.length === 0) return [];
  const stillShared = async (): Promise<boolean> => {
    const now = await groupRecordsHere(services, context, entityType);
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
