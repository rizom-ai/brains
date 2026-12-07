import {
  a2aEntryResolveContract,
  entryLinkResolveContract,
  siteBuildRequestContract,
  siteEntryLinksContract,
} from "@brains/contracts";
import {
  entityCreatedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { parseEntryAddress } from "@brains/utils/entry-address";
import {
  entryLinkPages,
  entryLinkSchema,
  reresolveLinks,
  resolveForFollowing,
  resolveNewLinks,
  type EntryLinksDeps,
  type EntryResolution,
} from "./entry-links";

const everyEntry = internalFullScope(
  "a link to another brain's entry is resolved wherever it is written",
);

/** Ask the brain an address names where its entry is, through A2A. */
async function resolveThroughA2A(
  runtime: Pick<ServiceRuntime, "messaging">,
  written: string,
): Promise<EntryResolution> {
  const address = parseEntryAddress(written);
  if (address?.brain === undefined) return { status: "not-found" };
  const asked = await runtime.messaging.request(a2aEntryResolveContract, {
    brain: address.brain,
    entityType: address.type,
    id: address.id,
  });
  if (asked.status !== "answered") return { status: "unreachable" };
  const answer = asked.data;
  if (answer.status === "found") {
    return {
      status: "found",
      url: answer.entry.url,
      title: answer.entry.title,
    };
  }
  return answer.status === "not-found"
    ? { status: "not-found" }
    : { status: "unreachable" };
}

/**
 * Links to other brains' entries, resolved to their pages: when an entry
 * that links to one is saved, again every day, and handed to the site when
 * it builds.
 */
export function registerEntryLinks(
  runtime: Pick<
    ServiceRuntime,
    | "listen"
    | "answer"
    | "messaging"
    | "entityReads"
    | "classRuntimeState"
    | "recurringCheck"
  >,
): void {
  const deps: EntryLinksDeps = {
    store: runtime.classRuntimeState.scoped({
      namespace: "agent-discovery.entry-links",
      schema: entryLinkSchema,
    }),
    resolve: (address) => resolveThroughA2A(runtime, address),
    requestRebuild: async (reason) => {
      await runtime.messaging.command(siteBuildRequestContract, { reason });
    },
  };

  for (const channel of [entityCreatedChannel, entityUpdatedChannel]) {
    runtime.listen(
      channel,
      async ({ payload }) => {
        const entity = await runtime.entityReads.getEntity({
          entityType: payload.entityType,
          id: payload.entityId,
          visibilityScope: everyEntry,
        });
        if (!entity?.content.includes("[[@")) return;
        await resolveNewLinks(deps, entity.content, new Date().toISOString());
      },
      { mode: "observe" },
    );
  }

  runtime.answer(siteEntryLinksContract, () => entryLinkPages(deps.store), {
    everyProcess: true,
  });

  // A person following a link, in an editor or Studio: the page last heard
  // of, else the brain asked now.
  runtime.answer(entryLinkResolveContract, ({ request }) =>
    resolveForFollowing(deps, request.address),
  );

  runtime.recurringCheck({
    id: "entry-link-refresh",
    cadence: "daily",
    deliverAlerts: false,
    run: async () => {
      await reresolveLinks(deps, new Date().toISOString());
      return {};
    },
  });
}
