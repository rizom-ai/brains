import { computeContentHash, stableJson } from "@brains/utils/hash";

export { stableJson };

/**
 * The revision of a stored entity, derived from the columns a writer can
 * change: content hash, metadata, visibility, the groups it is kept for,
 * and the brains it was written from,
 * which count only when there are any. Because it is computed from
 * the row rather than minted on write, every writer is covered, including
 * direct SQL, without a version table or triggers. Timestamps are excluded so
 * an identical state is the same revision.
 */
export function entityRevision({
  contentHash,
  metadata,
  visibility,
  groups,
  fromBrains,
}: {
  contentHash: string;
  metadata: unknown;
  visibility: string;
  groups?: readonly string[] | null | undefined;
  fromBrains?: readonly string[] | null | undefined;
}): string {
  // Pick explicitly: a full row carries timestamps that must not affect the token.
  return computeContentHash(
    stableJson({
      contentHash,
      metadata,
      visibility,
      ...(groups?.length ? { groups } : {}),
      ...(fromBrains?.length ? { fromBrains } : {}),
    }),
  );
}
