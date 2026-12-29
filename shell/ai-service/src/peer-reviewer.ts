import { createExternalActorId, type ActorRef } from "@brains/contracts";
import type { ConversationMessageActor } from "@brains/conversation-service";

export function hasPeerReviewer(identity: ActorRef | undefined): boolean {
  // MCP connections without a verified subject share a fallback identity.
  // Derive it only when checking an external caller: Studio also imports this
  // module, and its browser bundle has no server-side hashing implementation.
  return (
    identity?.kind === "user" ||
    (identity?.kind === "external" &&
      identity.externalActorId !== createExternalActorId("mcp", "anonymous"))
  );
}

export function isPeerReviewer(
  actor: ConversationMessageActor | null,
): boolean {
  return (
    actor?.role === "user" && !actor.isBot && hasPeerReviewer(actor.identity)
  );
}
