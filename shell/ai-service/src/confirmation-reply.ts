import { isPeerMessageTool } from "@brains/contracts/chat";

/** What a reply asks when an action waits for the user's approval. */
export const CONFIRMATION_REQUEST = "Confirmation required.";

const UNBACKED_REQUEST = /(?:^|\n)\s*confirmation required\.?\s*$/i;

/** What the model is told when its reply asks for an approval it never requested. */
export const MISSING_APPROVAL_REMINDER =
  "No approval was requested: that reply only wrote the confirmation sentence, so the user has nothing to approve. If the request needs a change, call the tool for it now, without confirmed; the approval request comes from that call. Otherwise answer the request without asking for confirmation.";

/** Whether a reply ends in the confirmation request, on a line of its own. */
export function asksForConfirmation(text: string): boolean {
  return UNBACKED_REQUEST.test(text);
}

/** A reply that asked for an approval nothing backs, without that request. */
export function withoutConfirmationRequest(text: string): string {
  const answer = text.replace(UNBACKED_REQUEST, "").trim();
  const nothingWaiting =
    "Nothing is waiting for your approval. If you still want a change, please ask for it again.";
  return answer ? `${answer}\n\n${nothingWaiting}` : nothingWaiting;
}

/**
 * The reply of a turn that proposes an approval-gated action: what the agent
 * wrote, then the confirmation request below it. The action's summary and
 * preview travel with the pending confirmation, which each interface shows
 * under the reply.
 */
export function composeConfirmationReply(
  agentText: string,
  pending: readonly { toolName: string }[] = [],
): string {
  // The model may already claim to have sent a message. Only the actual
  // server-side approval cards describe what is about to leave this Brain.
  if (pending.some(({ toolName }) => isPeerMessageTool(toolName)))
    return "Nothing sent yet. Review the message before sending.";
  const answer = agentText.trim();
  // Earlier replies in the history ask this, so the agent can echo it.
  const echoesRequest =
    answer.replace(/\.$/, "").toLowerCase() ===
    CONFIRMATION_REQUEST.replace(/\.$/, "").toLowerCase();
  return answer && !echoesRequest
    ? `${answer}\n\n${CONFIRMATION_REQUEST}`
    : CONFIRMATION_REQUEST;
}
