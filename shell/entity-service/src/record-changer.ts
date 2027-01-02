import type { ActorRef } from "@brains/contracts";

/**
 * What an update writes of who last changed the record: its writer, when
 * that is a person, an agent or an outside account. The brain's own upkeep
 * (a service) and a write that names no writer write nothing, so the record
 * goes on naming whoever changed it before.
 */
export function changedBy(actor: ActorRef | undefined): {
  updatedBy?: ActorRef;
} {
  return actor && actor.kind !== "service" ? { updatedBy: actor } : {};
}
