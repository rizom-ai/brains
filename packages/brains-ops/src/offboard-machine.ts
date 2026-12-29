import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

import type { OffboardBackup } from "./offboard-backup";

/** How far the provider side of one user's retirement is. */
export type OffboardState =
  /** Serving, or as it was: nothing was changed. */
  | "in-service"
  /** Its content repository is archived, or it has none. */
  | "archived"
  /** No DNS record points to the server. */
  | "unrouted"
  | "deleted";

/**
 * What offboarding does to a user's provider resources, in the only order it
 * may happen. Where a user is, is read from the providers each time, so a
 * rerun goes on from wherever an earlier one stopped.
 */
export const offboardMachine: StateMachine<
  OffboardState,
  "archive" | "unroute" | "deleteServer"
> = defineStateMachine({
  name: "offboarding",
  initial: ["in-service", "archived", "unrouted", "deleted"],
  states: ["in-service", "archived", "unrouted", "deleted"],
  steps: {
    archive: { from: ["in-service"], to: "archived" },
    unroute: { from: ["archived"], to: "unrouted" },
    /** Only with a final backup that is current; see {@link finalBackupMachine}. */
    deleteServer: { from: ["unrouted"], to: "deleted" },
  },
});

/** Where a user is, by what the providers hold. */
export function offboardState(inspection: {
  server?: unknown;
  dnsRecords: readonly unknown[];
  contentRepoArchived: boolean;
}): OffboardState {
  if (!inspection.contentRepoArchived) return "in-service";
  if (inspection.dnsRecords.length > 0) return "archived";
  return inspection.server ? "unrouted" : "deleted";
}

/** What is held of a server that is to be deleted. */
export type FinalBackup =
  | { state: "none" }
  /** It holds all the server ever wrote, and is kept a while longer. */
  | { state: "current"; backup: OffboardBackup }
  /** The server was, or may have been, used since it was taken. */
  | { state: "outdated"; backup: OffboardBackup }
  /** Its deletion day has come. */
  | { state: "due"; backup: OffboardBackup };

/** A server is deleted only while its final backup is current. */
export const finalBackupMachine: StateMachine<
  FinalBackup["state"],
  "capture" | "serverUsed" | "dayCame"
> = defineStateMachine({
  name: "final backup",
  initial: ["none"],
  states: ["none", "current", "outdated", "due"],
  steps: {
    capture: { from: ["none", "outdated", "due"], to: "current" },
    serverUsed: { from: ["current"], to: "outdated" },
    dayCame: { from: ["current", "outdated"], to: "due" },
  },
});
