import {
  a2aEntryResolveContract,
  entryLinkResolveContract,
  siteBuildRequestContract,
  siteEntryLinksContract,
  SHARED_COPY_ENTITY_TYPE,
  type SharedEntity,
} from "@brains/contracts";
import {
  entityCreatedChannel,
  entityUpdatedChannel,
  internalFullScope,
  permissionToVisibilityScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import {
  entryLinkPages,
  entryLinkSchema,
  reresolveLinks,
  resolveForFollowing,
  resolveNewLinks,
  type EntryLinksDeps,
  type CopyHeld,
  type EntryResolution,
  type FollowAsker,
  type LostLink,
} from "./entry-links";
import { sharedCopyId } from "./shared-copies";
import { connectedBrains } from "./connected-brains";
import type { ContactApprovals } from "./contact-approvals";
import { sharedCopyMetadataSchema } from "../schemas/shared-copy";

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
 * `shared`, for an entry it shares with this brain too: its title, and its
 * signed document as text.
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
    return {
      status: "shared",
      title: titleOf(answer.entity),
      text: answer.entity.markdown,
    };
  }
  return answer.status === "not-found"
    ? { status: "not-found" }
    : { status: "unreachable" };
}

/**
 * The copy this brain holds of the entry at an address, read as the person
 * asking may see it: none on a brain without copies, and none whose owner
 * withdrew it.
 */
async function copyHeld(
  runtime: Pick<ServiceRuntime, "entityReads">,
  address: string,
  level: FollowAsker["level"],
): Promise<CopyHeld | undefined> {
  const source = parseEntryAddress(address);
  if (
    source?.brain === undefined ||
    !runtime.entityReads.hasEntityType(SHARED_COPY_ENTITY_TYPE)
  ) {
    return undefined;
  }
  const copy = await runtime.entityReads.getEntity({
    entityType: SHARED_COPY_ENTITY_TYPE,
    id: sharedCopyId(source.brain, source.type, source.id),
    visibilityScope: permissionToVisibilityScope(level),
  });
  const metadata = sharedCopyMetadataSchema.safeParse(copy?.metadata).data;
  const held = parseEntryAddress(metadata?.address ?? "");
  // Ids are slugs, so the copy found must be of this very address.
  return copy &&
    metadata?.sourceState === "active" &&
    held !== undefined &&
    formatEntryAddress(held) === address
    ? { title: metadata.title, copyId: copy.id }
    : undefined;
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
 * that links to a brain this brain is connected with is saved, again every
 * day, and handed to the site when it builds.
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
  approvals: Pick<ContactApprovals, "isApproved">,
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
    connectedBrains: async () =>
      (await connectedBrains(runtime, approvals, "admin")).map(
        ({ domain }) => domain,
      ),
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

  // A person following a link, in an editor or Studio: a copy held here, the
  // page last heard of, else the brain asked now.
  runtime.answer(entryLinkResolveContract, ({ request }) =>
    resolveForFollowing(
      {
        ...deps,
        copyOf: (address, level) => copyHeld(runtime, address, level),
      },
      request.address,
      {
        level: request.userPermissionLevel,
        readable: request.readable === true,
      },
    ),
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
