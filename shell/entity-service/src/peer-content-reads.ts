import { SHARED_COPY_ENTITY_TYPE, UNNAMED_BRAIN } from "@brains/contracts";
import { notePeerContent } from "@brains/operation-context";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";

const copyMetadataSchema = z.object({ address: z.string() });

/**
 * Called for each row a read gives, whatever is done with it: a copy is the
 * words of the brain it came from, and an entry written from another brain's
 * words may still hold them.
 */
export function noteRowRead(row: {
  entityType: string;
  metadata: unknown;
  fromBrains: string[] | null;
}): void {
  if (row.fromBrains?.length) notePeerContent(row.fromBrains);
  if (row.entityType !== SHARED_COPY_ENTITY_TYPE) return;
  const copy = copyMetadataSchema.safeParse(row.metadata).data;
  const brain = copy && parseEntryAddress(copy.address)?.brain;
  notePeerContent([brain ?? UNNAMED_BRAIN]);
}
