import { z } from "@brains/utils/zod";
import { clipPublicMessage, SdkError, toSdkError } from "./sdk-error";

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

/**
 * Whether writing an entry from these brains' words takes it off the site:
 * it is there for everyone now, and would be kept here from then on.
 */
export function leavesTheSite(
  stored: {
    visibility?: string | undefined;
    fromBrains?: readonly string[] | undefined;
  },
  brains: readonly string[],
): boolean {
  return (
    brains.length > 0 &&
    stored.visibility === "public" &&
    !stored.fromBrains?.length
  );
}

/** Why someone who is no Admin may not take a public entry off the site. */
export function onlyAdminKeepsHere(brains: readonly string[]): string {
  return `This holds what ${namedBrains(brains)} shared with this brain only, so saving it takes a public entry off the site. Only an Admin can do that. Taking their answer out of the draft does not change this, as words of it can remain. To save without it, leave the entry, discard the changes, open it again and make your own change. Or put this in a new entry.`;
}

/** What an Admin is asked before a public entry is taken off the site. */
export function keptHereQuestion(brains: readonly string[]): string {
  return `${keptHereNotice(brains)} Save anyway?`;
}

const STAYS_HERE_REFUSAL = "StaysHereRefusal";

/**
 * A write that would take a public entry off the site, which nobody agreed
 * to. Nothing was written, and trying again changes nothing.
 */
export class StaysHereRefusal extends SdkError {
  constructor(publicMessage: string) {
    super("invalid_input", { publicMessage: clipPublicMessage(publicMessage) });
    this.name = STAYS_HERE_REFUSAL;
  }

  static of(
    entry: { entityType: string; id: string },
    brains: readonly string[],
  ): StaysHereRefusal {
    return new StaysHereRefusal(
      `Nothing was saved. ${keptHereNotice(brains)} ${WRITE_APART_REMEDY} The entry is ${entry.entityType}/${entry.id}.`,
    );
  }
}

/**
 * The refusal an error is, or was raised for. Found by its name: a plugin can
 * carry a copy of the class of its own.
 */
export function staysHereRefusalIn(
  error: unknown,
): StaysHereRefusal | undefined {
  if (!(error instanceof Error)) return undefined;
  return error.name === STAYS_HERE_REFUSAL
    ? new StaysHereRefusal(toSdkError(error).publicMessage)
    : staysHereRefusalIn(error.cause);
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
