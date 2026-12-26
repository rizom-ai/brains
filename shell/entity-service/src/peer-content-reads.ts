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
 * The fields that hold an entry's own prose: what it says, or what was drawn
 * from its body. Every other field is a name, a date, a status, a tag, a
 * person or a link, however many words it has. A type that keeps prose in a
 * field of another name adds it here, and to docs/agent-discovery.md.
 */
export const PROSE_FIELDS: ReadonlySet<string> = new Set([
  "description",
  "excerpt",
  "subtitle",
  "summary",
  // An image's description.
  "alt",
  // The passage a comment is on.
  "after",
  "before",
  "quote",
  // A project's.
  "goal",
  "nextStep",
  "value",
  // The brain's own page, profile and style guide.
  "contactNote",
  "cta",
  "currentFocus",
  "intro",
  "mapCaption",
  "messaging",
  "refusal",
  "sections",
  "tagline",
  "visual",
  "voice",
  // What a skill says it does.
  "examples",
  // A copy's own header, prose fields among it.
  "sourceHeader",
]);

const holdsText = (value: unknown): boolean =>
  typeof value === "string"
    ? value.trim() !== ""
    : typeof value === "object" &&
      value !== null &&
      Object.values(value).some(holdsText);

/**
 * Whether an entry's fields hold words written in it, as an excerpt or a
 * description does, so that handing over the fields alone hands them over.
 */
export function carriesProse({ metadata }: { metadata: object }): boolean {
  return Object.entries(metadata).some(([field, value]) =>
    PROSE_FIELDS.has(field)
      ? holdsText(value)
      : typeof value === "object" &&
        value !== null &&
        carriesProse({ metadata: value }),
  );
}

/**
 * Say that an entry was read. The reads of this service say it of each row
 * they give, whatever is done with it. Who asks for many and hands over few,
 * as a search does, asks outside the tracking and says it of those.
 */
export function noteEntryRead(entry: EntryOrigin): void {
  notePeerContent(brainsBehind(entry));
}
