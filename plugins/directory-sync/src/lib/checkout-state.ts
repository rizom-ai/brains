import {
  mkdir,
  readFile,
  rename,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { pathExists } from "./fs-utils";
import { AWAITING_REPOSITORY } from "./local-checkout";

/**
 * How far the content directory's checkout is with its repository:
 *
 * - `absent`: there is no `.git`.
 * - `building`: a repository with content is being checked out. Its marker
 *   holds how that was decided, so a restart finishes that decision rather
 *   than making another over a half-built directory.
 * - `attaching`: an empty repository chosen in Studio is being attached. Its
 *   marker holds which, and is the proof that this brain made the checkout.
 * - `awaiting`: complete, and it never reached a repository. Until it does,
 *   what that holds is unknown, and meeting it is a first connection.
 * - `connected`: complete, and it goes on with its repository.
 *
 * A connection that is refused changes nothing: the checkout stays in the
 * state it was refused from.
 */
export type CheckoutState =
  "absent" | "building" | "attaching" | "awaiting" | "connected";

type CheckoutStep = "build" | "attach" | "move" | "release" | "wait" | "reach";

export const checkoutMachine: StateMachine<CheckoutState, CheckoutStep> =
  defineStateMachine({
    name: "checkout",
    // One can come from elsewhere: an operator's clone, or a restored folder.
    initial: ["absent", "connected"],
    states: ["absent", "building", "attaching", "awaiting", "connected"],
    steps: {
      build: { from: ["absent", "building"], to: "building" },
      attach: { from: ["absent", "attaching", "awaiting"], to: "attaching" },
      /** From its repository to one that holds the same history already. */
      move: { from: ["connected"], to: "attaching" },
      /** Back from Studio's repository to the one in brain.yaml. */
      release: { from: ["attaching", "awaiting", "connected"], to: "awaiting" },
      /**
       * No repository is configured, or a new checkout could not reach it.
       * One being attached waits as it is: its marker is the proof to go on by.
       */
      wait: {
        from: ["absent", "building", "awaiting", "connected"],
        to: "awaiting",
      },
      reach: {
        from: ["absent", "building", "attaching", "awaiting", "connected"],
        to: "connected",
      },
    },
  });

type MarkedState = "building" | "attaching" | "awaiting";
const markers: Readonly<Record<MarkedState, string>> = {
  building: "brains-checkout-in-progress",
  attaching: "rizom-owner-git.attaching.json",
  awaiting: AWAITING_REPOSITORY,
};
const marked: readonly MarkedState[] = ["building", "attaching", "awaiting"];

/**
 * The awaiting marker's text once local history was rewritten without a
 * repository. A repository that shares its older commits still holds what
 * was purged, and a merge would bring it back, so the two count as unrelated.
 */
export const HISTORY_REWRITTEN = "rewritten";

/** Where a new `.git` gets its first marker, before it is one. */
const STAGED_GIT_DIR = ".brains-new-git";

const inGitDir = (dataDir: string, name: string): string =>
  join(dataDir, ".git", name);

export async function checkoutState(dataDir: string): Promise<CheckoutState> {
  if (!(await pathExists(join(dataDir, ".git")))) return "absent";
  const present = await Promise.all(
    marked.map((state) => pathExists(inGitDir(dataDir, markers[state]))),
  );
  return marked.find((_, index) => present[index]) ?? "connected";
}

/** What a state's marker says; none while there is no such marker. */
export function markerText(
  dataDir: string,
  state: MarkedState,
): Promise<string | undefined> {
  return readFile(inGitDir(dataDir, markers[state]), "utf8").then(
    (text) => text.trim(),
    () => undefined,
  );
}

/**
 * Move the checkout into a marked state. The marker of a new `.git` is there
 * as soon as the `.git` is, so a brain that stops at any point leaves either
 * no checkout or one the next start knows for its own.
 */
export async function enterCheckoutState(
  dataDir: string,
  step: Exclude<CheckoutStep, "reach">,
  text = "",
): Promise<void> {
  const from = await checkoutState(dataDir);
  const to = checkoutMachine.take(from, step);
  const name = marked.find((state) => state === to);
  if (!name) return;
  if (from === "absent") {
    const staged = join(dataDir, STAGED_GIT_DIR);
    await clearStagedCheckout(dataDir);
    await mkdir(staged);
    await writeFile(join(staged, markers[name]), text, markerMode(name));
    await rename(staged, join(dataDir, ".git"));
    return;
  }
  // A marker that is there already keeps what it says, unless the step says
  // something new.
  if (text || (await markerText(dataDir, name)) === undefined)
    await replaceMarker(dataDir, name, text);
  if (step === "wait")
    await rm(inGitDir(dataDir, markers.building), { force: true });
  if (step === "release")
    await rm(inGitDir(dataDir, markers.attaching), { force: true });
}

/** The checkout is complete, and has reached its repository. */
export async function repositoryReached(dataDir: string): Promise<void> {
  checkoutMachine.take(await checkoutState(dataDir), "reach");
  await Promise.all(
    marked.map((state) =>
      rm(inGitDir(dataDir, markers[state]), { force: true }),
    ),
  );
}

/**
 * An attached checkout is complete: what its marker says becomes the binding
 * that later starts reuse it by.
 */
export async function bindAttachedCheckout(
  dataDir: string,
  bindingName: string,
): Promise<void> {
  checkoutMachine.take(await checkoutState(dataDir), "reach");
  await rm(inGitDir(dataDir, markers.awaiting), { force: true });
  await rename(
    inGitDir(dataDir, markers.attaching),
    inGitDir(dataDir, bindingName),
  );
}

/** Whether the checkout has yet to reach its repository for the first time. */
export async function awaitsRepository(dataDir: string): Promise<boolean> {
  const state = await checkoutState(dataDir);
  return state !== "absent" && state !== "connected";
}

/** The local history was rewritten: meeting a repository starts anew. */
export async function markHistoryRewritten(dataDir: string): Promise<void> {
  await replaceMarker(dataDir, "awaiting", HISTORY_REWRITTEN);
}

export async function historyRewritten(dataDir: string): Promise<boolean> {
  return (await markerText(dataDir, "awaiting")) === HISTORY_REWRITTEN;
}

/** Remove what a start that stopped before its `.git` existed left behind. */
export async function clearStagedCheckout(dataDir: string): Promise<void> {
  const staged = join(dataDir, STAGED_GIT_DIR);
  if (!(await pathExists(staged))) return;
  // It holds a marker at most; anything else is not this brain's to delete,
  // and then removing the folder fails.
  await Promise.all(
    marked.map((state) => rm(join(staged, markers[state]), { force: true })),
  );
  await rmdir(staged);
}

/** Written beside and moved over, so a marker is never half written. */
async function replaceMarker(
  dataDir: string,
  state: MarkedState,
  text: string,
): Promise<void> {
  const path = inGitDir(dataDir, markers[state]);
  await writeFile(`${path}.new`, text, markerMode(state));
  await rename(`${path}.new`, path);
}

/** Which repository a brain is attached to is for the brain's own user. */
function markerMode(state: MarkedState): { mode?: number } {
  return state === "attaching" ? { mode: 0o600 } : {};
}
