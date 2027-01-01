import type { GuestTurnSettlement } from "@brains/contracts/chat";
import { getErrorMessage } from "@brains/utils/error";
import { emptyUsage } from "./agent-machine";
import type { AgentResponse } from "./agent-types";
import { AIProviderDeclinedError, aiProviderDeclinedMessage } from "./errors";

/** A visitor's turn that failed, with what its model calls had cost by then. */
export class GuestTurnFailedError extends Error {
  public readonly settlement: GuestTurnSettlement;

  constructor(cause: unknown, settlement: GuestTurnSettlement) {
    super(getErrorMessage(cause), { cause });
    this.name = "GuestTurnFailedError";
    this.settlement = settlement;
  }
}

/**
 * What a failed turn hands its transport: an error, never an answer, with
 * what it cost. The visitor is told only that it failed, or that the provider
 * declined it and they can rephrase.
 */
export function failedGuestResponse(
  error: unknown,
  settlement: GuestTurnSettlement,
): AgentResponse {
  const cause = error instanceof GuestTurnFailedError ? error.cause : error;
  return {
    ...(cause instanceof AIProviderDeclinedError
      ? { text: aiProviderDeclinedMessage, error: aiProviderDeclinedMessage }
      : { text: "", error: "Guest execution unavailable" }),
    usage: emptyUsage,
    guestSettlement:
      error instanceof GuestTurnFailedError ? error.settlement : settlement,
  };
}
