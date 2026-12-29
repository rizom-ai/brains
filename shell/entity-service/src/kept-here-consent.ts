import { sameBrains, type EntityJobOptions } from "@brains/contracts";

/**
 * Someone's agreement that a public entry leaves the site, because it is now
 * written from what certain other brains shared. The entity service refuses
 * such a write without it, whoever makes it.
 *
 * Only what asks a person, or reads a file in which a person states it, may
 * import this module: the approval of a system tool, Studio's review, the
 * applying of a conflict and a file's import. An architecture rule names
 * them. Everything else handles the refusal.
 */

/** This module's own, so options cannot be given an agreement elsewhere. */
const AGREED: unique symbol = Symbol("kept-here-consent");

interface EntryAddress {
  entityType: string;
  id: string;
}

interface Agreement {
  entry: EntryAddress;
  brains: readonly string[];
  /** The write that took it. */
  usedBy?: object;
}

/** Every agreement given, by what the options carry: nothing else counts. */
const given = new WeakMap<object, Agreement>();

/** Write options that carry the agreement, for one write to one entry. */
export type WithKeptHereConsent<T extends EntityJobOptions> = T &
  EntityJobOptions & { readonly [AGREED]: object };

/**
 * The options of a write to `entry` that someone agreed takes it off the
 * site for what exactly these brains shared. They serve one write.
 */
export function withKeptHereConsent<T extends EntityJobOptions>(
  { entityType, id }: EntryAddress,
  brains: readonly string[],
  options: T,
): WithKeptHereConsent<T> {
  const carried = Object.freeze({});
  given.set(carried, { entry: { entityType, id }, brains: [...brains] });
  return { ...options, [AGREED]: carried };
}

/**
 * Take the agreement a write carries: whether someone agreed that it takes
 * `entry` off the site for these brains. `write` is the write itself, which
 * may ask again when its transaction is retried; no other write may.
 */
export function takeKeptHereConsent(
  options: EntityJobOptions | undefined,
  entry: EntryAddress,
  brains: readonly string[],
  write: object,
): boolean {
  const carried = options && AGREED in options ? options[AGREED] : undefined;
  const agreement =
    typeof carried === "object" && carried !== null
      ? given.get(carried)
      : undefined;
  if (!agreement || (agreement.usedBy && agreement.usedBy !== write))
    return false;
  agreement.usedBy = write;
  return (
    agreement.entry.entityType === entry.entityType &&
    agreement.entry.id === entry.id &&
    sameBrains(agreement.brains, brains)
  );
}
