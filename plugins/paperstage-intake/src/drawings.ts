import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { DRAWN_PIECE_ID, familyDrawingFrom } from "@brains/paperstage-format";
import { KEPT_DRAFT_DAYS } from "./draft";
import { eachApart } from "./maintenance";

/** What removing a talk's pictures takes. */
export interface PicturesRuntime {
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntityTypes" | "listEntities"
  >;
  entityWrites: Pick<ServiceRuntime["entityWrites"], "deleteEntity">;
}

/** A deleted talk, as its deletion names it. */
export interface DeletedTalk {
  content: string;
  metadata: Record<string, unknown>;
}

/**
 * How long a drawn piece no talk shows is kept: twice as long as the editor
 * keeps a draft. A draft is kept while it is touched within that time, so
 * a picture drawn for a talk still being written is gone only once its
 * draft has been worked on a month after drawing and then left for one.
 */
export const UNUSED_DRAWING_DAYS: number = 2 * KEPT_DRAFT_DAYS;

const DAY_MS = 86_400_000;

/** A piece drawn on request, wherever a text names it. */
const DRAWN_REFERENCE = /\bdrawn-[a-z0-9]{12,32}\b/g;

const PIECE = "paperstage-piece";
const IMAGE = "image";

const SCOPE = internalFullScope(
  "a talk's pictures are removed only when nothing else shows them",
);

/**
 * Whether any record but the picture itself names it: a talk's outline or
 * cover, a set, a post. A substring match, so a near-miss keeps it.
 */
async function stillUsed(
  runtime: PicturesRuntime,
  pictureType: string,
  id: string,
): Promise<boolean> {
  for (const entityType of runtime.entityReads.getEntityTypes()) {
    if (entityType === pictureType) continue;
    const found = await runtime.entityReads.listEntities({
      entityType,
      options: {
        limit: 1,
        filter: { contentContains: id, visibilityScope: SCOPE },
      },
    });
    if (found.length > 0) return true;
  }
  return false;
}

/** Removes a picture nothing shows, and a piece's drawings in the other families with it. Answers what went. */
async function removeUnused(
  runtime: PicturesRuntime,
  entityType: string,
  id: string,
  expectedContentHash?: string,
): Promise<string[]> {
  if (await stillUsed(runtime, entityType, id)) return [];
  const removed = await runtime.entityWrites.deleteEntity({
    entityType,
    id,
    ...(expectedContentHash ? { options: { expectedContentHash } } : {}),
  });
  if (!removed) return [];
  if (entityType !== PIECE) return [id];
  const drawings = await runtime.entityReads.listEntities({
    entityType: PIECE,
    options: { filter: { metadata: { from: id }, visibilityScope: SCOPE } },
  });
  for (const drawing of drawings)
    await runtime.entityWrites.deleteEntity({
      entityType: PIECE,
      id: drawing.id,
    });
  return [id, ...drawings.map((drawing) => drawing.id)];
}

/**
 * Remove a deleted talk's pictures that nothing else shows: the pieces
 * drawn for it and its cover image. They are the visitor's as much as the
 * outline is, so they go with it. Library pieces are never drawn ones, and
 * stay. Answers what went.
 */
export async function removePicturesOf(
  runtime: PicturesRuntime,
  talk: DeletedTalk,
): Promise<string[]> {
  const drawn = [...new Set(talk.content.match(DRAWN_REFERENCE) ?? [])];
  const cover = talk.metadata["coverImageId"];
  const covers: string[] = typeof cover === "string" && cover ? [cover] : [];
  const pictures: Array<[string, string]> = [
    ...drawn.map((id): [string, string] => [PIECE, id]),
    ...covers.map((id): [string, string] => [IMAGE, id]),
  ];
  const removed: string[] = [];
  // Never stopped halfway: no later sweep takes a cover that is left.
  const { signal } = new AbortController();
  await eachApart(pictures, signal, async ([entityType, id]) => {
    removed.push(...(await removeUnused(runtime, entityType, id)));
  });
  return removed;
}

/**
 * Remove drawn pieces nothing shows once they are older than
 * `UNUSED_DRAWING_DAYS`: drawn for a talk never made, or for one deleted
 * before its pictures went with it. A drawing in another family goes as soon
 * as its piece is gone: it may have been finished after. Answers what went.
 */
export async function sweepUnusedDrawings(
  runtime: PicturesRuntime,
  signal: AbortSignal,
  now: number = Date.now(),
): Promise<string[]> {
  const pieces = await allPieces(runtime);
  const known = new Set(pieces.map((piece) => piece.id));
  const due = pieces.filter((piece) => {
    const drawingOf = familyDrawingFrom(piece.id)?.from;
    if (drawingOf && DRAWN_PIECE_ID.test(drawingOf) && !known.has(drawingOf))
      return true;
    return (
      DRAWN_PIECE_ID.test(piece.id) &&
      now - Date.parse(piece.updated) >= UNUSED_DRAWING_DAYS * DAY_MS
    );
  });
  const removed: string[] = [];
  await eachApart(due, signal, async (piece) => {
    removed.push(
      ...(await removeUnused(runtime, PIECE, piece.id, piece.contentHash)),
    );
  });
  return removed;
}

const PAGE = 500;

/** Every piece, a page at a time. */
async function allPieces(
  runtime: PicturesRuntime,
  offset = 0,
): Promise<
  Awaited<ReturnType<PicturesRuntime["entityReads"]["listEntities"]>>
> {
  const page = await runtime.entityReads.listEntities({
    entityType: PIECE,
    options: { limit: PAGE, offset, filter: { visibilityScope: SCOPE } },
  });
  return page.length < PAGE
    ? page
    : [...page, ...(await allPieces(runtime, offset + PAGE))];
}
