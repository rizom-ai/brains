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
import type { StubSource } from "./entity-write-types";
import { entities, type Entity } from "./schema/entities";
import type { BaseEntity } from "./types";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
/** How long a queue has to take a new placeholder's job. */
const ORPHAN_AFTER_MS = 60 * 60 * 1000;
const allocationSchema = z.object({ revision: z.string() });
const failureSchema = allocationSchema.extend({
  /** Set for one that stands for what a person gave, a file or an address,
   * which only a new attempt removes. */
  upload: z.literal(true).optional(),
  failedAt: z.number().int().positive(),
});

/** What is about to be stored of an entry, as its marker is read from it. */
interface StubWrite {
  entity: BaseEntity;
  markdown: string;
  metadata: Record<string, unknown>;
  contentHash: string;
}

function markerOf(
  source: StubSource,
  revision: string,
  failedAt?: number,
): string {
  return JSON.stringify({
    revision,
    ...(source === "upload" && { upload: true }),
    ...(failedAt !== undefined && { failedAt }),
  });
}

export type GenerationStubState = "none" | "allocated" | "failed" | "removed";

export type GenerationStubStep =
  "allocate" | "fail" | "failAgain" | "clear" | "remove" | "takeBack";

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
    /** A further attempt of its job failed too: only the reason changed. */
    failAgain: { from: ["failed"], to: "failed" },
    /** Anything else was written to the entry, so it is an entry like others. */
    clear: { from: ["none", "allocated", "failed"], to: "none" },
    /** Only an untouched failure goes: expired, reviewed or tried anew. */
    remove: { from: ["failed"], to: "removed" },
    /** Its job was never queued, so nothing will come to it. */
    takeBack: { from: ["allocated"], to: "removed" },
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

/** Even a marked generation may carry a file somebody uploaded. */
function fromUpload(metadata: Record<string, unknown>): boolean {
  return (
    Boolean(metadata["sourceUploadId"]) ||
    metadata["attachmentType"] === "uploaded"
  );
}

/** Whether it holds nothing: no text of anyone's, and no file. */
export function empty(
  entityType: string,
  content: string,
  metadata: Record<string, unknown>,
): boolean {
  if (metadata["superseded"]) return false;
  if (entityType === "document" || entityType === "image")
    return content === "";
  const body = markdownBody(content, { trim: true });
  return (
    body === "" ||
    (entityType === "deck" && body === `# ${metadata["title"]}\n\n---`)
  );
}

function revisionOf({ entity, contentHash, metadata }: StubWrite): string {
  return entityRevision({
    contentHash,
    metadata,
    visibility: entity.visibility,
    groups: entity.groups,
  });
}

/** These private markers never travel through frontmatter, sync or a caller's metadata. */
export function allocatedStub(
  write: StubWrite,
  source: StubSource,
): string | null {
  const { entity, markdown, metadata } = write;
  if (
    (metadata["status"] !== "generating" && metadata["status"] !== "pending") ||
    !empty(entity.entityType, markdown, metadata) ||
    (source === "generation" && fromUpload(metadata))
  )
    return null;
  return markerOf(source, revisionOf(write));
}

/** Whether nothing was written yet where a generation is to write: any other
 * update clears the marker, and a placeholder holds no text. */
export function untouchedStub({
  generationStub,
}: Pick<Entity, "generationStub">): boolean {
  return generationStubState(generationStub) !== "none";
}

/** A real failure is eligible only if the original allocation, or its earlier
 * failure, is still untouched. Every other update clears eligibility, even an
 * edit later undone. */
export function failedStub(
  write: StubWrite,
  previousRevision: string | undefined,
): SQL | null {
  const { entity, markdown, metadata } = write;
  if (
    !previousRevision ||
    metadata["status"] !== "failed" ||
    !empty(entity.entityType, markdown, metadata)
  )
    return null;
  const marker = entities.generationStub;
  const revision = revisionOf(write);
  const failedAt = Date.now();
  return sql`CASE
    WHEN json_extract(${marker}, '$.revision') IS NOT ${previousRevision} THEN NULL
    WHEN json_extract(${marker}, '$.upload') THEN ${markerOf("upload", revision, failedAt)}
    ELSE ${markerOf("generation", revision, failedAt)}
  END`;
}

/**
 * Proof that an entry is a placeholder the brain made for something that then
 * failed, and that nobody wrote to it since. Whatever was asked for may be
 * tried again in its place: it holds nothing.
 */
export function untouchedFailure(
  row: Entity,
): { proof: string; failedAt: number; source: StubSource } | undefined {
  const marker = row.generationStub;
  if (
    !marker ||
    !generationStubMachine.can(generationStubState(marker), "remove") ||
    row.metadata["status"] !== "failed"
  )
    return undefined;
  const failure = failureSchema.safeParse(JSON.parse(marker));
  if (
    !failure.success ||
    entityRevision(row) !== failure.data.revision ||
    !empty(row.entityType, row.content, row.metadata)
  )
    return undefined;
  return {
    proof: computeContentHash(marker),
    failedAt: failure.data.failedAt,
    source: failure.data.upload ? "upload" : "generation",
  };
}

/** One that may go for good, with nothing in its place: a manual review can
 * waive the wait, never this. What an upload was to fill says that the file
 * is not in the brain, so it stays. */
export function verifiedFailure(
  row: Entity,
): { proof: string; failedAt: number } | undefined {
  const failure = untouchedFailure(row);
  if (
    failure?.source !== "generation" ||
    fromUpload(row.metadata) ||
    row.groups !== null ||
    row.sharingKey !== null
  )
    return undefined;
  return { proof: failure.proof, failedAt: failure.failedAt };
}

/** Whether it is still the empty placeholder that was made for a job. */
function untouchedAllocation(row: Entity): boolean {
  const marker = row.generationStub;
  if (
    !marker ||
    !generationStubMachine.can(generationStubState(marker), "takeBack")
  )
    return false;
  const allocation = allocationSchema.safeParse(JSON.parse(marker));
  return (
    allocation.success &&
    entityRevision(row) === allocation.data.revision &&
    empty(row.entityType, row.content, row.metadata)
  );
}

/** What a deletion says of the placeholder it removes. */
export interface StubGuard {
  expiredStub?: string;
  reviewedStub?: string;
  replacedStub?: string;
  unqueuedStub?: true;
}

/** Recheck the exact evidence and, for automatic expiry, the clock, at deletion. */
export async function canRemoveStub(
  db: Pick<EntityDB, "select">,
  entityType: string,
  id: string,
  guard: StubGuard,
): Promise<boolean> {
  const [row] = await db
    .select()
    .from(entities)
    .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
  if (!row) return false;
  if (guard.unqueuedStub) return untouchedAllocation(row);
  if (guard.replacedStub !== undefined)
    return untouchedFailure(row)?.proof === guard.replacedStub;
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
        sql`json_extract(${entities.generationStub}, '$.upload') IS NULL`,
        sql`${cursor} > ${after}`,
        sql`json_extract(${entities.generationStub}, '$.failedAt') <= ${Date.now() - RETENTION_MS}`,
      ),
    )
    .orderBy(asc(cursor))
    .limit(PAGE_SIZE);
}
