import {
  a2aEntrySearchContract,
  entrySearchAcrossBrainsContract,
} from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { connectedBrains } from "./connected-brains";
import type { ContactApprovals } from "./contact-approvals";
import { ENTRY_SEARCH_TIMEOUT_MS, searchAcrossBrains } from "./entry-search";

/**
 * Searching the connected brains for what a person typed, answered for the
 * drive and anything else that asks: the brains are the approved ones this
 * brain keeps and has not archived, as the person may see them, and each is
 * searched through A2A, with no language model on either side. The words
 * are embedded once here and their vector sent beside them.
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
        connected: async () =>
          (
            await connectedBrains(
              runtime,
              approvals,
              request.userPermissionLevel,
            )
          ).map((brain) => brain.domain),
        search: async (asked) => {
          const answer = await runtime.messaging.request(
            a2aEntrySearchContract,
            asked,
          );
          return answer.status === "answered" ? answer.data : undefined;
        },
        // As this brain's own search embeds the words, so a brain on the
        // same model compares the vector and embeds nothing itself.
        embed: (query) => runtime.entityReads.embedSearchQuery(query),
        timeoutMs: options.timeoutMs ?? ENTRY_SEARCH_TIMEOUT_MS,
        now: options.now ?? Date.now,
        busyUntil,
      },
      request,
    ),
  );
}
