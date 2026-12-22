import type { DeviceDatabase } from "./device-database";

const FIRST_WAIT_MS = 60_000;
const LONGEST_WAIT_MS = 6 * 60 * 60_000;
/** Without trouble for this long, a person starts with a clean slate. */
const FORGIVEN_AFTER_MS = 24 * 60 * 60_000;

/**
 * Whether to leave this person's device out for now. Everyone's devices end
 * when the crypto library fails on one person's data. That person then waits,
 * four times longer after each time, so the others have the process to
 * themselves; it is remembered in the store, which every start looks at.
 */
export async function heldBack(
  database: DeviceDatabase,
  firstWaitMs: number = FIRST_WAIT_MS,
): Promise<boolean> {
  const now = Date.now();
  const until = Number(database.read("held_until") ?? 0);
  if (!database.interrupted) return now < until;
  const failures =
    now - until > FORGIVEN_AFTER_MS
      ? 1
      : Number(database.read("library_failures") ?? 0) + 1;
  const wait = Math.min(firstWaitMs * 4 ** (failures - 1), LONGEST_WAIT_MS);
  await database.write({
    library_failures: String(failures),
    held_until: String(now + wait),
  });
  return true;
}
