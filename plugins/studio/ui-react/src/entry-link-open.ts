import {
  SHARED_COPY_ENTITY_TYPE,
  type EntryLinkResolution,
} from "@brains/contracts";
import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";
import { httpUrlSchema } from "@brains/utils/http-url";
import { studioEntityPath } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";

/** The parts of a newly opened browser tab this uses. */
export interface EntryLinkTab {
  opener: unknown;
  location: { href: string };
  document: {
    title: string;
    body: { textContent: string | null; style: { whiteSpace: string } } | null;
  };
  close(): void;
}

export interface EntryLinkOpenDeps {
  /** A blank tab, opened while the click still allows it; none when blocked. */
  openTab(): EntryLinkTab | null;
  /** Where the entry an address names is, as the brain tells it. */
  resolve(address: string): Promise<EntryLinkResolution>;
  /** Where Studio shows a copy held here, by its id. */
  copyHref(copyId: string): string;
}

/**
 * Open another brain's entry a link names, in a new tab. The tab opens at
 * once, as the click allows, and goes, once the brain says where the entry
 * is, to the copy held here, shown read-only in Studio; else to its page;
 * else it shows the text the brain shares with this one, as written. When
 * there is nothing to show, it says why.
 */
export async function openOtherBrainEntry(
  written: string,
  deps: EntryLinkOpenDeps,
): Promise<void> {
  const parsed = parseEntryAddress(written);
  if (parsed?.brain === undefined) return;
  const address = formatEntryAddress({
    brain: parsed.brain,
    type: parsed.type,
    id: parsed.id,
  });
  const tab = deps.openTab();
  if (!tab) return;
  const answer = await deps
    .resolve(address)
    .catch((): EntryLinkResolution => ({ status: "not-answering" }));
  if (answer.status === "found") {
    // The tab is still Studio's own: a `javascript:` or `data:` page would
    // run as the person, so only a web page is opened.
    const page = httpUrlSchema.safeParse(answer.url).data;
    if (page === undefined) {
      tab.close();
      return;
    }
    // The page is another site's: it gets no hold on Studio.
    tab.opener = null;
    tab.location.href = page;
    return;
  }
  if (answer.status === "copy") {
    tab.location.href = deps.copyHref(answer.copyId);
    return;
  }
  if (answer.status === "shared") {
    // Plain text in a blank tab: read, never edited.
    tab.document.title = answer.title;
    if (tab.document.body) {
      tab.document.body.style.whiteSpace = "pre-wrap";
      tab.document.body.textContent = answer.text;
    }
    return;
  }
  const brain = `@${parsed.brain}`;
  const why =
    answer.status === "not-found"
      ? `${brain} shows no entry ${address}, or not to you.`
      : `${brain} does not answer, so ${address} cannot be opened now.`;
  tab.document.title = address;
  if (tab.document.body) tab.document.body.textContent = why;
}

/** Where Studio shows a copy held here: its entry, under Studio's own path. */
export function studioCopyHref(copyId: string): string {
  return studioEntityPath(
    getStudioRouterBasePath(),
    SHARED_COPY_ENTITY_TYPE,
    copyId,
  );
}
