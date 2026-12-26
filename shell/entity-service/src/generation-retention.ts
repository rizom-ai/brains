import { and, asc, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import type { EntityDB } from "./db";
import { entityRevision } from "./entity-revision";
import type { EntityWriteGuard } from "./entity-write-planner";
import { entities, type Entity } from "./schema/entities";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
const failureSchema = z.object({
  revision: z.string(),
  failedAt: z.number().int().positive(),
});

/** Even a marked generation may carry authored text or a file. Never expire those. */
function placeholder(
  entityType: string,
  content: string,
  metadata: Record<string, unknown>,
): boolean {
  if (
    metadata["sourceUploadId"] ||
    metadata["superseded"] ||
    metadata["attachmentType"] === "uploaded"
  )
    return false;
  if (entityType === "document" || entityType === "image")
    return content === "";
  const body = markdownBody(content, { trim: true });
  return (
    body === "" ||
    (entityType === "deck" && body === `# ${metadata["title"]}\n\n---`)
  );
}

function revisionOf({
  entity,
  contentHash,
  metadata,
}: EntityWriteGuard): string {
  return entityRevision({
    contentHash,
    metadata,
    visibility: entity.visibility,
    groups: entity.groups,
  });
}

/** These private markers never travel through frontmatter, sync or a caller's metadata. */
export function allocatedStub(write: EntityWriteGuard): string | null {
  const { entity, markdown, metadata } = write;
  if (
    (metadata["status"] !== "generating" && metadata["status"] !== "pending") ||
    !placeholder(entity.entityType, markdown, metadata)
  )
    return null;
  return JSON.stringify({ revision: revisionOf(write) });
}

/** Whether nothing was written yet where a generation is to write: any other
 * update clears the marker, and a placeholder holds no text. */
export function untouchedStub({
  generationStub,
}: Pick<Entity, "generationStub">): boolean {
  return generationStub !== null;
}

/** A real failure is eligible only if the original allocation is still untouched.
 * Every other update clears eligibility, even an edit later undone. */
export function failedStub(
  write: EntityWriteGuard,
  previousRevision: string | undefined,
): SQL | null {
  const { entity, markdown, metadata } = write;
  if (
    !previousRevision ||
    metadata["status"] !== "failed" ||
    !placeholder(entity.entityType, markdown, metadata)
  )
    return null;
  const pending = JSON.stringify({ revision: previousRevision });
  const failed = JSON.stringify({
    revision: revisionOf(write),
    failedAt: Date.now(),
  });
  return sql`CASE WHEN ${entities.generationStub} = ${pending} THEN ${failed} ELSE NULL END`;
}

/** Recheck the clock and exact reviewed evidence inside the delete transaction. */
export async function canExpireStub(
  db: Pick<EntityDB, "select">,
  entityType: string,
  id: string,
  marker: string,
): Promise<boolean> {
  const failure = failureSchema.safeParse(JSON.parse(marker));
  if (!failure.success || failure.data.failedAt > Date.now() - RETENTION_MS)
    return false;
  const [row] = await db
    .select()
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        eq(entities.id, id),
        eq(entities.generationStub, marker),
        isNull(entities.groups),
        isNull(entities.sharingKey),
      ),
    );
  return (
    !!row &&
    row.metadata["status"] === "failed" &&
    entityRevision(row) === failure.data.revision &&
    placeholder(entityType, row.content, row.metadata)
  );
}

/** Cycle through bounded pages so referenced failures cannot starve later ones. */
export async function expiredStubPage(
  db: EntityDB,
  after: number,
): Promise<
  Array<
    Pick<Entity, "entityType" | "id" | "generationStub"> & { cursor: number }
  >
> {
  const cursor = sql<number>`rowid`;
  return db
    .select({
      cursor,
      entityType: entities.entityType,
      id: entities.id,
      generationStub: entities.generationStub,
    })
    .from(entities)
    .where(
      and(
        isNotNull(entities.generationStub),
        isNull(entities.groups),
        isNull(entities.sharingKey),
        sql`${cursor} > ${after}`,
        sql`json_extract(${entities.generationStub}, '$.failedAt') <= ${Date.now() - RETENTION_MS}`,
      ),
    )
    .orderBy(asc(cursor))
    .limit(PAGE_SIZE);
}
