import type { Entity } from "./schema/entities";
import { z } from "@brains/utils/zod";
import {
  normalizeContentVisibility,
  type ContentVisibility,
} from "@brains/contracts";
import { noteRowRead } from "./shared-copy-reads";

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
  created: number;
  updated: number;
  metadata: Record<string, unknown>;
}

/**
 * Convert a Drizzle entity row into the normalized shape consumed by serializers.
 */
export function normalizeEntityRow(
  row: Entity & { frozen?: boolean },
): EntityData {
  noteRowRead(row);
  return {
    ...(row.frozen && { frozen: true }),
    id: row.id,
    entityType: row.entityType,
    content: row.content,
    contentHash: row.contentHash,
    visibility: normalizeContentVisibility(row.visibility),
    groups: row.groups,
    created: row.created,
    updated: row.updated,
    metadata: metadataSchema.parse(row.metadata),
  };
}
