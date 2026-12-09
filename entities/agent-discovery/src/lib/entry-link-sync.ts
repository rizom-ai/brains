import {
  a2aEntryResolveContract,
  entryLinkResolveContract,
  siteBuildRequestContract,
  siteEntryLinksContract,
  type SharedEntity,
} from "@brains/contracts";
import {
  entityCreatedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import {
  entryLinkPages,
  entryLinkSchema,
  reresolveLinks,
  resolveForFollowing,
  resolveNewLinks,
  type EntryLinksDeps,
  type EntryResolution,
  type LostLink,
} from "./entry-links";

const everyEntry = internalFullScope(
  "a link to another brain's entry is resolved wherever it is written",
);

/** An entry's title, as its document names it, else its id. */
function titleOf(entity: SharedEntity): string {
  const { data } = readMarkdownFrontmatter(entity.markdown);
  const title: unknown = Reflect.get(Object(data), "title");
  return typeof title === "string" && title.trim() !== "" ? title : entity.id;
}

/**
 * Ask the brain an address names where its entry is, through A2A; with
 * `shared`, for an entry it shares with this brain too, of which only the
 * title is kept.
 */
async function resolveThroughA2A(
  runtime: Pick<ServiceRuntime, "messaging">,
  written: string,
  options?: { shared?: boolean },
): Promise<EntryResolution> {
  const address = parseEntryAddress(written);
  if (address?.brain === undefined) return { status: "not-found" };
  const asked = await runtime.messaging.request(a2aEntryResolveContract, {
    brain: address.brain,
    entityType: address.type,
    id: address.id,
    ...(options?.shared && { shared: true }),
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
  if (answer.status === "shared") {
    return { status: "shared", title: titleOf(answer.entity) };
  }
  return answer.status === "not-found"
    ? { status: "not-found" }
    : { status: "unreachable" };
}

/** The Inbox's word on a link that stopped resolving. */
function lostLinkAlert(lost: LostLink): {
  dedupeKey: string;
  title: string;
  body: string;
} {
  const named = lost.title ? `${lost.title} (${lost.address})` : lost.address;
  const brain = parseEntryAddress(lost.address)?.brain ?? lost.address;
  return {
    // One flag for each time it stops.
    dedupeKey: `entry-link:${lost.address}:${lost.since}`,
    title: "A link to another brain's entry stopped resolving",
    body:
      lost.status === "not-found"
        ? `${named}: ${brain} no longer shows this entry to this brain. Links to it are kept, and show their words.`
        : `${named}: ${brain} does not answer. Links to it are kept, with the page it last gave.`,
  };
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
    resolve: (address, options) => resolveThroughA2A(runtime, address, options),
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
    // A link that stops resolving is flagged in the Inbox, not sent on.
    deliverAlerts: false,
    run: async () => {
      const lost = await reresolveLinks(deps, new Date().toISOString());
      return { alerts: lost.map(lostLinkAlert) };
    },
  });
}
