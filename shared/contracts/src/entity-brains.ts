import { z } from "@brains/utils/zod";

/** A brain that shared something, where its name was not kept. */
export const UNNAMED_BRAIN = "another brain";

/** What names a brain: its domain, or that its name was not kept. */
export const brainNameSchema: z.ZodString = z
  .string()
  .trim()
  .max(253)
  .regex(/^(?:another brain|[a-z\d][a-z\d-]*(?:\.[a-z\d-]+)*(?::\d+)?)$/i);

/** A stated name when it is one; anything else is a brain nobody can name. */
function brainNamed(stated: string): string {
  const name = stated.trim();
  return name === "" || brainNameSchema.safeParse(name).success
    ? name
    : UNNAMED_BRAIN;
}

/** Each brain once, in a stable order. */
export function distinctBrains(brains: Iterable<string>): string[] {
  return [...new Set([...brains].map((brain) => brain.trim()))]
    .filter((brain) => brain.length > 0)
    .sort();
}

/**
 * The brains whose shared content an entry was written from, by domain. It
 * was shared with this brain alone, so while an entry names any, it is this
 * brain's own to read and goes to no other brain and no public page.
 */
export const fromBrainsSchema: z.ZodPipe<
  z.ZodArray<z.ZodString>,
  z.ZodTransform<string[], string[]>
> = z
  .array(z.string())
  .transform((names) => distinctBrains(names.map(brainNamed)));

/**
 * The same as a file states it, which a person may have edited: one name, a
 * list, or anything else that is not empty, which names a brain nobody
 * knows. A key that cannot be read never opens the entry.
 */
export function readFromBrains(stated: unknown): string[] {
  if (stated === undefined || stated === null || stated === false) return [];
  const names = Array.isArray(stated) ? stated : [stated];
  return distinctBrains(
    names.map((name) =>
      typeof name === "string"
        ? brainNamed(name)
        : name === null
          ? ""
          : UNNAMED_BRAIN,
    ),
  );
}

/** Brains as a sentence names them: "a.example, b.example and c.example". */
export function namedBrains(brains: readonly string[]): string {
  const last = brains.at(-1) ?? UNNAMED_BRAIN;
  const others = brains.slice(0, -1);
  return others.length > 0 ? `${others.join(", ")} and ${last}` : last;
}

/** How an entry kept here for another brain's words goes out after all. */
export const ALLOW_SHARING_REMEDY =
  "An admin can choose Allow sharing in Details.";

/** Why an entry written from other brains' words does not go out to everyone. */
export function keptHereReason(brains: readonly string[]): string {
  return `Written from what ${namedBrains(brains)} shared with this brain only. ${ALLOW_SHARING_REMEDY}`;
}

/** What becomes of a public entry once it is written from other brains' words. */
export function keptHereNotice(brains: readonly string[]): string {
  return `This was written using what ${namedBrains(brains)} shared with this brain only. The entry will stay in this brain: the site leaves it out and other brains cannot read it until an admin chooses Allow sharing in its Details in Studio.`;
}

/** How such an entry is written without staying here. */
export const WRITE_APART_REMEDY =
  "To keep it public, make the change in Studio, or in a conversation that did not use their content.";

/** Whether two entries were written from the same brains. */
export function sameBrains(
  left: readonly string[] | undefined,
  right: readonly string[] | undefined,
): boolean {
  return (
    JSON.stringify(distinctBrains(left ?? [])) ===
    JSON.stringify(distinctBrains(right ?? []))
  );
}
