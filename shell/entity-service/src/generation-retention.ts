import {
  and,
  asc,
  eq,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { computeContentHash } from "@brains/utils/hash";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import type { EntityDB } from "./db";
import { entityRevision } from "./entity-revision";
import type { EntityWriteGuard } from "./entity-write-planner";
import { entities, type Entity } from "./schema/entities";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
/** How long a queue has to take a new placeholder's job. */
const ORPHAN_AFTER_MS = 60 * 60 * 1000;
const failureSchema = z.object({
  revision: z.string(),
  failedAt: z.number().int().positive(),
});

export type GenerationStubState = "none" | "allocated" | "failed" | "removed";

export type GenerationStubStep = "allocate" | "fail" | "clear" | "remove";

/**
 * An entry made to hold a generation before there is one. Its state is its
 * private marker, read by `generationStubState`, and an entry with a marker is
 * one nothing else has written to.
 */
export const generationStubMachine: StateMachine<
  GenerationStubState,
  GenerationStubStep
> = defineStateMachine({
  name: "generation stub",
  initial: ["none"],
  states: ["none", "allocated", "failed", "removed"],
  steps: {
    allocate: { from: ["none"], to: "allocated" },
    fail: { from: ["allocated"], to: "failed" },
    /** Anything else was written to the entry, so it is an entry like others. */
    clear: { from: ["none", "allocated", "failed"], to: "none" },
    /** Only an untouched failure goes, once expired or reviewed. */
    remove: { from: ["failed"], to: "removed" },
  },
});

export function generationStubState(
  marker: string | null,
): GenerationStubState {
  if (marker === null) return "none";
  return failureSchema.safeParse(JSON.parse(marker)).success
    ? "failed"
    : "allocated";
}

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
  return generationStubState(generationStub) !== "none";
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

/** A manual review can waive the wait, never proof of an untouched failure. */
export function verifiedFailure(
  row: Entity,
): { proof: string; failedAt: number } | undefined {
  const marker = row.generationStub;
  if (
    !marker ||
    !generationStubMachine.can(generationStubState(marker), "remove") ||
    row.groups !== null ||
    row.sharingKey !== null ||
    row.metadata["status"] !== "failed"
  )
    return undefined;
  const failure = failureSchema.safeParse(JSON.parse(marker));
  if (
    !failure.success ||
    entityRevision(row) !== failure.data.revision ||
    !placeholder(row.entityType, row.content, row.metadata)
  )
    return undefined;
  return { proof: computeContentHash(marker), failedAt: failure.data.failedAt };
}

/** Recheck the exact evidence and, for automatic expiry, the clock, at deletion. */
export async function canRemoveStub(
  db: Pick<EntityDB, "select">,
  entityType: string,
  id: string,
  guard: { expiredStub?: string; reviewedStub?: string },
): Promise<boolean> {
  const [row] = await db
    .select()
    .from(entities)
    .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
  if (!row) return false;
  const failure = verifiedFailure(row);
  if (!failure) return false;
  return guard.expiredStub !== undefined
    ? row.generationStub === guard.expiredStub &&
        failure.failedAt <= Date.now() - RETENTION_MS
    : failure.proof === guard.reviewedStub;
}

/** Placeholders allocated long enough ago that a job should be on its way. */
export async function waitingStubs(
  db: EntityDB,
): Promise<Array<Pick<Entity, "entityType" | "id">>> {
  return db
    .select({ entityType: entities.entityType, id: entities.id })
    .from(entities)
    .where(
      and(
        isNotNull(entities.generationStub),
        sql`json_extract(${entities.generationStub}, '$.failedAt') IS NULL`,
        lte(entities.created, Date.now() - ORPHAN_AFTER_MS),
      ),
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
