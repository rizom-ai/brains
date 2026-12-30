import { and, eq, getTableColumns, gt, inArray, or } from "drizzle-orm";
import type { IJobQueueService } from "@brains/job-queue";
import { frozenColumn } from "./current-entities";
import type { EntityDB } from "./db";
import { readEntityRow } from "./entity-data";
import { artifactMention, unreferenced } from "./entity-deletion";
import { dependentsOf } from "./entity-dependents";
import type { EntityQueries } from "./entity-queries";
import { entityRevision } from "./entity-revision";
import type { EntitySerializer } from "./entity-serializer";
import { untouchedFailure, verifiedFailure } from "./generation-retention";
import { readerConditions } from "./reader-conditions";
import { entities } from "./schema/entities";
import type { EntityRegistry } from "./types";
import type { ArtifactRequest, ArtifactReview } from "./entity-service-types";

const USES_PER_PAGE = 5;

/**
 * The proof that a new attempt may take the place of this entry: a
 * placeholder the brain made that failed, that nobody wrote to since and
 * that holds no other entry. Nothing for any other entry, a failed one with
 * text among them. Being named somewhere is no reason to keep it, as the new
 * attempt has its id. Deletion checks the proof again.
 */
export async function replaceableFailure(
  db: EntityDB,
  registry: EntityRegistry,
  request: Pick<ArtifactRequest, "entityType" | "id" | "visibilityScope">,
): Promise<string | null> {
  const { entityType, id, visibilityScope } = request;
  const [row] = await db
    .select({
      ...getTableColumns(entities),
      ...frozenColumn(registry, entityType),
    })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        eq(entities.id, id),
        ...readerConditions(visibilityScope),
      ),
    )
    .limit(1);
  const failure = row && !row.frozen ? untouchedFailure(row) : undefined;
  if (!failure || (await dependentsOf(registry, request, db)).length)
    return null;
  return failure.proof;
}

/** Inspect only a visible candidate. Check blockers at every visibility, but
 * disclose only readable addresses. Deletion rechecks inside the transaction. */
export async function reviewArtifact(
  db: EntityDB,
  registry: EntityRegistry,
  serializer: EntitySerializer,
  queries: EntityQueries,
  jobs: IJobQueueService,
  request: ArtifactRequest,
  mentionedInChat: (id: string) => Promise<boolean>,
): Promise<ArtifactReview | null> {
  const { entityType, id, visibilityScope, replacementId } = request;
  if (!registry.hasEntityType(entityType) || !id || id.includes("\0"))
    return null;
  const [row] = await db
    .select({
      ...getTableColumns(entities),
      ...frozenColumn(registry, entityType),
    })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        eq(entities.id, id),
        ...readerConditions(visibilityScope),
      ),
    )
    .limit(1);
  if (
    row?.id !== id ||
    row.frozen ||
    row.sharingKey !== null ||
    row.groups?.length ||
    row.metadata["superseded"] ||
    row.fromBrains?.length
  )
    return null;
  const failure = verifiedFailure(row);
  if (!replacementId && !failure) return null;
  const entity = await serializer.convertToEntity(readEntityRow(row), true);
  if (!entity) throw new Error("Unreadable cleanup candidate");
  if ((await dependentsOf(registry, request, db)).length) return null;
  const snapshot = { entity, revision: entityRevision(row) };
  const replacement = replacementId
    ? await queries.getEntityWriteSnapshot({
        entityType,
        id: replacementId,
        visibilityScope,
        source: true,
      })
    : null;
  if (
    replacementId &&
    (replacement?.entity.visibility !== entity.visibility ||
      !(Date.parse(replacement.entity.created) > row.created))
  )
    return null;
  const mentioned = !(await unreferenced(db, entityType, id));
  if (mentioned || (await mentionedInChat(id))) {
    if (!replacement) return null;
    // Seek by the full primary key. An earlier link can vanish between
    // requests without shifting a later draft off the next page.
    const after = request.usesAfter;
    const uses = mentioned
      ? await db
          .select({ entityType: entities.entityType, id: entities.id })
          .from(entities)
          .where(
            and(
              artifactMention(entityType, id),
              ...readerConditions(visibilityScope),
              inArray(entities.entityType, registry.getAllEntityTypes()),
              after &&
                or(
                  gt(entities.id, after.id),
                  and(
                    eq(entities.id, after.id),
                    gt(entities.entityType, after.entityType),
                  ),
                ),
            ),
          )
          .orderBy(entities.id, entities.entityType)
          .limit(USES_PER_PAGE + 1)
      : [];
    const nextAfter =
      uses.length > USES_PER_PAGE ? uses[USES_PER_PAGE - 1] : undefined;
    return {
      ...snapshot,
      kind: "used",
      replacement,
      uses: uses.slice(0, USES_PER_PAGE),
      ...(nextAfter && { nextAfter }),
    };
  }
  if (
    (await jobs.getActiveJobs()).some(
      (job) =>
        job.data.includes(id) || job.data.includes(encodeURIComponent(id)),
    )
  )
    return null;
  if (replacement) return { ...snapshot, kind: "unused", replacement };
  return failure ? { ...snapshot, kind: "failed", ...failure } : null;
}
