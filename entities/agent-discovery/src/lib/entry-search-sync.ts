import {
  a2aEntrySearchContract,
  entrySearchAcrossBrainsContract,
} from "@brains/contracts";
import {
  permissionToVisibilityScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { ContactApprovals } from "./contact-approvals";
import { ENTRY_SEARCH_TIMEOUT_MS, searchAcrossBrains } from "./entry-search";

/**
 * Searching the connected brains for what a person typed, answered for the
 * drive and anything else that asks: the brains are the approved ones this
 * brain keeps and has not archived, as the person may see them, and each is
 * searched through A2A, with no model on either side.
 */
export function registerEntrySearch(
  runtime: Pick<ServiceRuntime, "answer" | "messaging" | "entityReads">,
  approvals: Pick<ContactApprovals, "isApproved">,
  options: { now?: () => number; timeoutMs?: number } = {},
): void {
  // Kept for as long as the brain runs: a brain that said busy is left
  // alone until its time is up.
  const busyUntil = new Map<string, number>();
  runtime.answer(entrySearchAcrossBrainsContract, ({ request }) =>
    searchAcrossBrains(
      {
        connected: async () => {
          if (!runtime.entityReads.hasEntityType("agent")) return [];
          const agents = await runtime.entityReads.listEntities({
            entityType: "agent",
            options: {
              filter: {
                visibilityScope: permissionToVisibilityScope(
                  request.userPermissionLevel,
                ),
              },
            },
          });
          const kept = agents.filter(
            (agent) => agent.metadata["status"] !== "archived",
          );
          const approved = await Promise.all(
            kept.map((agent) => approvals.isApproved(agent.id)),
          );
          return kept
            .filter((_, index) => approved[index])
            .map((agent) => agent.id);
        },
        search: async (asked) => {
          const answer = await runtime.messaging.request(
            a2aEntrySearchContract,
            asked,
          );
          return answer.status === "answered" ? answer.data : undefined;
        },
        timeoutMs: options.timeoutMs ?? ENTRY_SEARCH_TIMEOUT_MS,
        now: options.now ?? Date.now,
        busyUntil,
      },
      request,
    ),
  );
}
