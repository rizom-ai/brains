import {
  DEFAULT_PUBLIC_TURN_MICRO_USD,
  spendReserveContract,
  spendSettleContract,
  type AgentResponse,
} from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { ChatIdentityResolution } from "./chat-identity";
import { toPlatformText } from "./chat-platform";
import type { ChatThread } from "./types";

export async function postBudgetRefusal(thread: ChatThread): Promise<void> {
  await thread.post(
    toPlatformText(thread.id, "This brain cannot answer right now."),
  );
}

/** Null means no credit: tell the sender, without running an agent turn. */
export async function withPublicChatBudget<T extends AgentResponse | void>(
  host: Pick<InterfaceRuntime, "request">,
  identity: ChatIdentityResolution,
  run: () => Promise<T>,
): Promise<T | null> {
  if (identity.isAnchor || identity.permissionLevel !== "public") return run();

  let leaseId: string;
  try {
    const reservation = await host.request(spendReserveContract, {
      feature: { id: "public-chat", label: "Public chat" },
      quoteMicroUsd: DEFAULT_PUBLIC_TURN_MICRO_USD,
    });
    if (
      reservation.status !== "answered" ||
      reservation.data.kind !== "reserved"
    )
      return null;
    leaseId = reservation.data.leaseId;
  } catch {
    // An unreachable ledger cannot authorize a paid public turn.
    return null;
  }

  let cost: number | "unknown" = "unknown";
  try {
    const response = await run();
    const measured = response?.guestSettlement?.cost;
    if (measured?.state === "known") cost = measured.microUsd;
    return response;
  } finally {
    try {
      await host.request(spendSettleContract, { leaseId, cost });
    } catch {
      // The ledger charges an unsettled lease at expiry. Never repeat the turn.
    }
  }
}
