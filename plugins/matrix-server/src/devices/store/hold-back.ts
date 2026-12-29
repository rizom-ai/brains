import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { DeviceDatabase } from "./device-database";

const FIRST_WAIT_MS = 60_000;
const LONGEST_WAIT_MS = 6 * 60 * 60_000;
/** Without trouble for this long, a person starts with a clean slate. */
const FORGIVEN_AFTER_MS = 24 * 60 * 60_000;
/** The failure that a new device may be the answer to. */
const REPLACED_AT = 2;

/** What a store keeps when the person's next device takes it over. */
export const TROUBLE: readonly string[] = ["library_failures", "held_until"];

export type Admission = "welcome" | "held-back" | "unusable";

/**
 * Whoever is not welcome does not run, so only someone welcome can end the
 * process. Time welcomes who is held back; a new device, who had to give the
 * old one up.
 */
export const admissionMachine: StateMachine<
  Admission,
  "hold-back" | "give-up" | "welcome"
> = defineStateMachine({
  name: "device admission",
  initial: ["welcome"],
  states: ["welcome", "held-back", "unusable"],
  steps: {
    "hold-back": { from: ["welcome"], to: "held-back" },
    "give-up": { from: ["welcome"], to: "unusable" },
    welcome: { from: ["held-back", "unusable"], to: "welcome" },
  },
});

/**
 * Whether this person's device may run now. Everyone's devices end when the
 * crypto library fails on one person's data. The first time, that person
 * waits a little, so the others have the process to themselves. The second
 * time their device is given up for a new one, which starts without the data
 * the library failed on. If that fails too, the data is in what the new one
 * takes over, and the person waits, four times longer after each time.
 *
 * All of it is in the store, and outlives the device: every start looks here.
 */
export async function admission(
  database: DeviceDatabase,
  deviceId: string,
  firstWaitMs: number = FIRST_WAIT_MS,
): Promise<Admission> {
  const now = Date.now();
  const until = Number(database.read("held_until") ?? 0);
  if (!database.interrupted) {
    // Said again until the new device is there, whatever came in between.
    if (database.read("given_up") === deviceId) return "unusable";
    return now < until ? "held-back" : "welcome";
  }
  const failures =
    now - until > FORGIVEN_AFTER_MS
      ? 1
      : Number(database.read("library_failures") ?? 0) + 1;
  const givenUp = failures === REPLACED_AT;
  const wait = givenUp
    ? 0
    : Math.min(firstWaitMs * 4 ** (failures - 1), LONGEST_WAIT_MS);
  await database.write({
    library_failures: String(failures),
    held_until: String(now + wait),
    ...(givenUp && { given_up: deviceId }),
  });
  return admissionMachine.take("welcome", givenUp ? "give-up" : "hold-back");
}
