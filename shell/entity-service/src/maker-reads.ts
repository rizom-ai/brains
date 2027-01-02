import type { ActorRef, ContentVisibility } from "@brains/contracts";
import { normalizeEntityRow, type EntityData } from "./entity-data";
import { noteEntryRead } from "./peer-content-reads";
import { isPeerBrainRead } from "./reader-conditions";
import type { Entity } from "./schema/entities";

/**
 * Whether a reader is told who made a record and who last changed it: this brain's own people are,
 * which a scope wider than public says. A visitor and another brain are
 * not, and neither is a read that names no scope.
 */
function namesMaker(scope: ContentVisibility | undefined): boolean {
  return scope !== undefined && scope !== "public" && !isPeerBrainRead();
}

/**
 * What a reader at this scope is given of who made a record, or of who
 * last changed it.
 */
export function makerFor(
  createdBy: ActorRef | null,
  scope: ContentVisibility | undefined,
): ActorRef | null {
  return namesMaker(scope) ? createdBy : null;
}

/**
 * A row given to a reader at this scope, in the shape serializers consume,
 * with who made it and who last changed it when that reader is told (`makerFor`). Every other read
 * of a row leaves it out (`readEntityRow`).
 */
export function readEntityRowFor(
  row: Entity,
  scope: ContentVisibility | undefined,
): EntityData {
  noteEntryRead(row);
  return {
    ...normalizeEntityRow(row),
    createdBy: makerFor(row.createdBy, scope),
    updatedBy: makerFor(row.updatedBy, scope),
  };
}
