import { createExternalActorId, type ActorRef } from "@brains/contracts";
import type { ConversationMessageActor } from "@brains/conversation-service";

// An MCP connection without a verified subject shares this fallback identity.
// It is not a person, unlike the terminal operator or a platform account.
const anonymousMcp = createExternalActorId("mcp", "anonymous");

export function hasPeerReviewer(identity: ActorRef | undefined): boolean {
  return (
    identity?.kind === "user" ||
    (identity?.kind === "external" && identity.externalActorId !== anonymousMcp)
  );
}

export function isPeerReviewer(
  actor: ConversationMessageActor | null,
): boolean {
  return (
    actor?.role === "user" && !actor.isBot && hasPeerReviewer(actor.identity)
  );
}
