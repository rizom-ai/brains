import { z } from "./zod";

/**
 * A registered type's name: lowercase words joined by dashes. It can never
 * hold a dot or an `@`, so a type is never mistaken for a brain.
 */
export const ENTITY_TYPE_NAME: RegExp = /^[a-z][a-z0-9-]*$/;

/** Whether a name is one a type may be registered under. */
export function isEntityTypeName(name: string): boolean {
  return ENTITY_TYPE_NAME.test(name);
}

/** A brain as an address names it: its domain, lowercased, with a port if it has one. */
const BRAIN = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d+)?$/;

type EntryAddressSchema = z.ZodObject<{
  brain: z.ZodOptional<z.ZodString>;
  type: z.ZodString;
  id: z.ZodString;
  heading: z.ZodOptional<z.ZodString>;
}>;

/**
 * Where an entry is, anywhere in the network: its brain's domain (absent for
 * this brain), its type, its id as stored, and a heading within it.
 */
export const entryAddressSchema: EntryAddressSchema = z.object({
  brain: z.string().regex(BRAIN).optional(),
  type: z.string().regex(ENTITY_TYPE_NAME),
  id: z.string().min(1),
  heading: z.string().min(1).optional(),
});

export type EntryAddress = z.output<typeof entryAddressSchema>;

/**
 * A field holding another brain's entry, as written: `@brain/type/id`,
 * with no heading. A source id can contain literal spaces between words;
 * its spelling is independent of the record key and page slug.
 */
export const otherBrainAddressSchema: z.ZodString = z
  .string()
  .regex(
    /^@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d+)?\/[a-z][a-z0-9-]*\/[^#\s]+(?: +[^#\s]+)*$/,
  );

/**
 * Reads an address as it is written: `@yeehaa.io/post/x#heading` for an
 * entry of another brain, `post/x#heading` for one of this brain. Nothing
 * when it is not one.
 */
export function parseEntryAddress(written: string): EntryAddress | undefined {
  const text = written.trim();
  const hashAt = text.indexOf("#");
  const path = hashAt === -1 ? text : text.slice(0, hashAt);
  const heading = hashAt === -1 ? "" : text.slice(hashAt + 1).trim();
  const parts = path.split("/");
  const [brain, type, ...id] = path.startsWith("@")
    ? [parts[0]?.slice(1).toLowerCase(), ...parts.slice(1)]
    : [undefined, ...parts];
  const parsed = entryAddressSchema.safeParse({
    ...(brain !== undefined && { brain }),
    type,
    id: id.join("/"),
    ...(heading && { heading }),
  });
  return parsed.success ? parsed.data : undefined;
}

/** Writes an address in the one form it is read in. */
export function formatEntryAddress(address: EntryAddress): string {
  const brain = address.brain ? `@${address.brain}/` : "";
  const heading = address.heading ? `#${address.heading}` : "";
  return `${brain}${address.type}/${address.id}${heading}`;
}
