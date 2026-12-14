import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";

/** What removing a deleted talk's drawings takes. */
export interface DrawingsRuntime {
  entityReads: Pick<ServiceRuntime["entityReads"], "listEntities">;
  entityWrites: Pick<ServiceRuntime["entityWrites"], "deleteEntity">;
}

/** A piece drawn on request, wherever a text names it. */
const DRAWN_REFERENCE = /\bdrawn-[a-z0-9]{12,32}\b/g;

/** Where a drawn piece can still be shown from. */
const SHOWN_IN = ["paperstage", "paperstage-set"] as const;

const SCOPE = internalFullScope(
  "a deleted talk's drawings are removed unless something still shows them",
);

async function stillShown(
  runtime: DrawingsRuntime,
  id: string,
): Promise<boolean> {
  for (const entityType of SHOWN_IN) {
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

/**
 * Remove the pieces drawn for a deleted talk that nothing else shows. A
 * drawing is the visitor's as much as the outline is, so it goes with the
 * talk; one another talk or a set still shows stays. Answers what went.
 */
export async function removeDrawingsOf(
  runtime: DrawingsRuntime,
  content: string,
): Promise<string[]> {
  const drawn = [...new Set(content.match(DRAWN_REFERENCE) ?? [])];
  const removed: string[] = [];
  for (const id of drawn) {
    if (await stillShown(runtime, id)) continue;
    const deleted = await runtime.entityWrites.deleteEntity({
      entityType: "paperstage-piece",
      id,
    });
    if (deleted) removed.push(id);
  }
  return removed;
}
