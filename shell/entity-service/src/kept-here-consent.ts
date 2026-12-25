import type { EntityJobOptions } from "@brains/contracts";

/**
 * Someone's agreement that a public entry leaves the site, because it is now
 * written from what another brain shared. The entity service refuses such a
 * write without it, whoever makes it.
 *
 * Only what asks a person, or reads a file in which a person states it, may
 * import this module: the approval of a system tool, Studio's review, the
 * applying of a conflict and a file's import. An architecture rule names
 * them. Everything else handles the refusal.
 */

/**
 * Not exported, so no caller can write the agreement itself. The same in
 * every copy of this module: a packed plugin can carry one of its own.
 */
const AGREED: unique symbol = Symbol.for("@brains/kept-here-consent");

interface EntryAddress {
  entityType: string;
  id: string;
}

const addressOf = ({ entityType, id }: EntryAddress): string =>
  `${entityType}/${id}`;

/** Write options that carry the agreement, for the one entry it was given for. */
export type WithKeptHereConsent<T extends EntityJobOptions> = T &
  EntityJobOptions & { readonly [AGREED]: string };

/** The options of a write to `entry` that someone agreed takes it off the site. */
export function withKeptHereConsent<T extends EntityJobOptions>(
  entry: EntryAddress,
  options: T,
): WithKeptHereConsent<T> {
  return { ...options, [AGREED]: addressOf(entry) };
}

/** Whether someone agreed that this write takes `entry` off the site. */
export function agreedToKeepHere(
  options: EntityJobOptions | undefined,
  entry: EntryAddress,
): boolean {
  return (
    options !== undefined &&
    AGREED in options &&
    options[AGREED] === addressOf(entry)
  );
}
