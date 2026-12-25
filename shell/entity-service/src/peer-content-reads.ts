import {
  SHARED_COPY_ENTITY_TYPE,
  UNNAMED_BRAIN,
  distinctBrains,
} from "@brains/contracts";
import { notePeerContent } from "@brains/operation-context";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";

const copyMetadataSchema = z.object({ address: z.string() });

interface EntryOrigin {
  entityType: string;
  metadata: unknown;
  fromBrains?: readonly string[] | null | undefined;
}

/**
 * The brains whose words an entry may hold: a copy is the words of the brain
 * it came from, and an entry written from another brain's words may still
 * hold them.
 */
export function brainsBehind(entry: EntryOrigin): string[] {
  const written = entry.fromBrains ?? [];
  if (entry.entityType !== SHARED_COPY_ENTITY_TYPE)
    return distinctBrains(written);
  const copy = copyMetadataSchema.safeParse(entry.metadata).data;
  const brain = copy && parseEntryAddress(copy.address)?.brain;
  return distinctBrains([...written, brain ?? UNNAMED_BRAIN]);
}

/**
 * Say that an entry was read. The reads of this service say it of each row
 * they give, whatever is done with it. Who asks for many and hands over few,
 * as a search does, asks outside the tracking and says it of those.
 */
export function noteEntryRead(entry: EntryOrigin): void {
  notePeerContent(brainsBehind(entry));
}
