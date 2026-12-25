import { z } from "@brains/utils/zod";

/** A brain that shared something, where its name was not kept. */
export const UNNAMED_BRAIN = "another brain";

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
> = z.array(z.string()).transform(distinctBrains);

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
      typeof name === "string" ? name : name === null ? "" : UNNAMED_BRAIN,
    ),
  );
}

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
