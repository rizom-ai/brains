import type { EntryLinkResolution } from "@brains/contracts";
import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";

/** The parts of a newly opened browser tab this uses. */
export interface EntryLinkTab {
  opener: unknown;
  location: { href: string };
  document: { title: string; body: { textContent: string | null } | null };
  close(): void;
}

export interface EntryLinkOpenDeps {
  /** A blank tab, opened while the click still allows it; none when blocked. */
  openTab(): EntryLinkTab | null;
  /** Where the entry an address names is, as the brain tells it. */
  resolve(address: string): Promise<EntryLinkResolution>;
}

/**
 * Open the page of another brain's entry a link names, in a new tab. The tab
 * opens at once, as the click allows, and goes to the page once the brain
 * says where it is; when there is no page to go to, it says why.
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
    // The page is another site's: it gets no hold on Studio.
    tab.opener = null;
    tab.location.href = answer.url;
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
