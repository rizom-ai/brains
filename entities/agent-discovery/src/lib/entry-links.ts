import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";
import { findWikiLinks, parseWikiTarget } from "@brains/utils/wiki-link";
import { z } from "@brains/utils/zod";

/**
 * What a brain last said about one of its entries a link here names: its
 * page and title, that it shows no such entry, or nothing, when it did not
 * answer. A brain that did not answer keeps the page it last gave.
 */
export const entryLinkSchema: z.ZodObject<{
  status: z.ZodEnum<{
    found: "found";
    "not-found": "not-found";
    unreachable: "unreachable";
  }>;
  url: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  resolvedAt: z.ZodString;
}> = z.object({
  status: z.enum(["found", "not-found", "unreachable"]),
  url: z.string().optional(),
  title: z.string().optional(),
  resolvedAt: z.string(),
});

export type EntryLink = z.output<typeof entryLinkSchema>;

/** One answer from the brain asked. */
export type EntryResolution =
  | { status: "found"; url: string; title: string }
  | { status: "not-found" }
  | { status: "unreachable" };

export interface EntryLinksDeps {
  /** What was last resolved, by address as a link writes it. */
  readonly store: {
    get(key: string): Promise<EntryLink | null>;
    set(key: string, value: EntryLink): Promise<void>;
    list(): Promise<Array<{ key: string; value: EntryLink }>>;
  };
  /** Ask the brain an address names where its entry is. */
  resolve(address: string): Promise<EntryResolution>;
  requestRebuild(reason: string): Promise<void>;
}

/**
 * The entries of other brains a body links to: each address once, as a
 * link writes it without its heading. Links in code are not links.
 */
export function linkedAddresses(markdown: string): string[] {
  const addresses = findWikiLinks(markdown).flatMap((link) => {
    const { brain, type, id } = parseWikiTarget(link.target);
    return brain !== undefined && type !== undefined && id
      ? [formatEntryAddress({ brain, type, id })]
      : [];
  });
  return [...new Set(addresses)];
}

/** The page a link shows: the last one given, even by a brain now silent. */
function pageOf(link: EntryLink | null): string | undefined {
  return link?.status === "not-found" ? undefined : link?.url;
}

/** Ask for one address and keep the answer; whether its page changed. */
async function resolveOne(
  deps: EntryLinksDeps,
  address: string,
  before: EntryLink | null,
  now: string,
): Promise<boolean> {
  const answer = await deps.resolve(address);
  const after: EntryLink =
    answer.status === "found"
      ? {
          status: "found",
          url: answer.url,
          title: answer.title,
          resolvedAt: now,
        }
      : {
          status: answer.status,
          ...(answer.status === "unreachable" &&
            before?.url !== undefined && { url: before.url }),
          ...(answer.status === "unreachable" &&
            before?.title !== undefined && { title: before.title }),
          resolvedAt: now,
        };
  await deps.store.set(address, after);
  return pageOf(before) !== pageOf(after);
}

async function resolveAll(
  deps: EntryLinksDeps,
  addresses: Array<{ address: string; before: EntryLink | null }>,
  now: string,
  reason: string,
): Promise<void> {
  const changed = await addresses.reduce<Promise<number>>(
    async (count, { address, before }) =>
      (await count) + ((await resolveOne(deps, address, before, now)) ? 1 : 0),
    Promise.resolve(0),
  );
  if (changed > 0) await deps.requestRebuild(reason);
}

/**
 * Resolve what a saved body links to on other brains, asking only about an
 * address not yet answered, or one whose brain did not answer. The site is
 * rebuilt when a link gains a page.
 */
export async function resolveNewLinks(
  deps: EntryLinksDeps,
  markdown: string,
  now: string,
): Promise<void> {
  const pending = await Promise.all(
    linkedAddresses(markdown).map(async (address) => ({
      address,
      before: await deps.store.get(address),
    })),
  );
  await resolveAll(
    deps,
    pending.filter(
      ({ before }) => before === null || before.status === "unreachable",
    ),
    now,
    "A link to another brain's entry has a page",
  );
}

/**
 * Ask again about every address once linked, so a page that moved or went
 * is followed. The site is rebuilt when a page changed.
 */
export async function reresolveLinks(
  deps: EntryLinksDeps,
  now: string,
): Promise<void> {
  const stored = await deps.store.list();
  await resolveAll(
    deps,
    stored.map(({ key, value }) => ({ address: key, before: value })),
    now,
    "Links to other brains' entries changed",
  );
}

/** Every linked entry's page, by address, for the site to link to. */
export async function entryLinkPages(
  store: EntryLinksDeps["store"],
): Promise<Record<string, string>> {
  const stored = await store.list();
  return Object.fromEntries(
    stored.flatMap(({ key, value }) => {
      const page = pageOf(value);
      return page === undefined ? [] : [[key, page]];
    }),
  );
}

/** What a person following a link is told of the entry it names. */
export type FollowedLink =
  | { status: "found"; title: string; url: string; stale?: boolean }
  | { status: "not-found" }
  | { status: "not-answering" };

/**
 * Where the entry another brain's address names is, for a person following
 * a link to it: the page last heard of when there is one, else the brain
 * asked now. A brain that does not answer gives the page it last gave, as
 * stale. Nothing is kept: only a saved link is.
 */
export async function resolveForFollowing(
  deps: Pick<EntryLinksDeps, "store" | "resolve">,
  written: string,
): Promise<FollowedLink> {
  const parsed = parseEntryAddress(written);
  if (parsed?.brain === undefined) return { status: "not-found" };
  const address = formatEntryAddress({
    brain: parsed.brain,
    type: parsed.type,
    id: parsed.id,
  });
  const before = await deps.store.get(address);
  if (before?.status === "found" && before.url !== undefined) {
    return { status: "found", title: before.title ?? address, url: before.url };
  }
  const answer = await deps.resolve(address);
  if (answer.status === "found") {
    return { status: "found", title: answer.title, url: answer.url };
  }
  if (answer.status === "not-found") return { status: "not-found" };
  return before?.url !== undefined
    ? {
        status: "found",
        title: before.title ?? address,
        url: before.url,
        stale: true,
      }
    : { status: "not-answering" };
}
