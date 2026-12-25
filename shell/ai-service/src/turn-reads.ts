import { readAsPeerBrain } from "@brains/entity-service";

/** Run a turn's own reads as whoever asked reads: another brain, over A2A, as a peer. */
export function readForTurn<T>(
  interfaceType: string | undefined,
  run: () => T,
): T {
  return interfaceType === "a2a" ? readAsPeerBrain(run) : run();
}
