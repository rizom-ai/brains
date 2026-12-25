import { z } from "@brains/utils/zod";
import type { ContentVisibility } from "./content-visibility";

/** What a people group may be called. */
export const peopleGroupNameSchema: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(80);

/** What two names of one group share: capitals A to Z do not tell them
 * apart, which is how the accounts database keeps group names unique. */
export function peopleGroupNameKey(name: string): string {
  return name.replace(/[A-Z]/gu, (letter) => letter.toLowerCase());
}

function distinctGroups(names: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = peopleGroupNameKey(name);
    if (!byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey]
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([, name]) => name);
}

/**
 * The people groups a record is kept for, by name: a file outlives the IDs
 * of the brain it came from. Each name once, in a stable order.
 */
export const entityGroupsSchema: z.ZodPipe<
  z.ZodArray<z.ZodString>,
  z.ZodTransform<string[], string[]>
> = z.array(peopleGroupNameSchema).transform(distinctGroups);

/** Whether two lists name the same groups. */
export function sameGroups(
  left: readonly string[] | undefined,
  right: readonly string[] | undefined,
): boolean {
  const keys = (names: readonly string[] = []): string =>
    JSON.stringify(distinctGroups(names).map(peopleGroupNameKey));
  return keys(left) === keys(right);
}

/**
 * Whether a caller may leave a record naming `next` where it names `stored`.
 * Naming a group opens the record to people, so only an Admin changes it; a
 * document that says nothing about groups changes none.
 */
export function canWriteGroups(
  level: "admin" | "trusted" | "public" | undefined,
  stored: readonly string[] | undefined,
  next: readonly string[] | undefined,
): boolean {
  return level === "admin" || next === undefined || sameGroups(stored, next);
}

/** The groups a record can have at a visibility: a public one has none. */
export function groupsAtVisibility(
  groups: readonly string[] | undefined,
  visibility: ContentVisibility,
): string[] {
  return visibility === "public" ? [] : [...(groups ?? [])];
}
