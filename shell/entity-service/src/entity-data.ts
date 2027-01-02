import type { Entity } from "./schema/entities";
import { z } from "@brains/utils/zod";
import {
  normalizeContentVisibility,
  type ActorRef,
  type ContentVisibility,
} from "@brains/contracts";
import { noteEntryRead } from "./peer-content-reads";

const metadataSchema = z.record(z.string(), z.unknown());

/**
 * Normalized entity row shape used by query and serialization layers.
 * Database timestamps are stored as Unix milliseconds; serializers expose ISO strings.
 */
export interface EntityData {
  frozen?: boolean;
  id: string;
  entityType: string;
  content: string;
  contentHash: string;
  visibility: ContentVisibility;
  groups: string[] | null;
  fromBrains: string[] | null;
  /** Who made the record; null when the brain was not told. */
  createdBy: ActorRef | null;
  /** Who last changed the record; null when nobody has since it was made. */
  updatedBy: ActorRef | null;
  created: number;
  updated: number;
  metadata: Record<string, unknown>;
}

/**
 * A row given to whoever asked for it, in the shape serializers consume.
 * Who made it and who last changed it are left out: only a read that knows
 * its reader's scope tells them (`readEntityRowFor`).
 */
export function readEntityRow(row: Entity): EntityData {
  noteEntryRead(row);
  return { ...normalizeEntityRow(row), createdBy: null, updatedBy: null };
}

/**
 * Convert a Drizzle entity row into the normalized shape consumed by serializers.
 */
export function normalizeEntityRow(
  row: Entity & { frozen?: boolean },
): EntityData {
  return {
    ...(row.frozen && { frozen: true }),
    id: row.id,
    entityType: row.entityType,
    content: row.content,
    contentHash: row.contentHash,
    visibility: normalizeContentVisibility(row.visibility),
    groups: row.groups,
    fromBrains: row.fromBrains,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    created: row.created,
    updated: row.updated,
    metadata: metadataSchema.parse(row.metadata),
  };
}
