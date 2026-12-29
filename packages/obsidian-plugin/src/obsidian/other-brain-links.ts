import { Notice, TFile, type App, type Plugin } from "obsidian";
import type { SyncEngine } from "@brains/vault-sync";
import {
  otherBrainAddress,
  otherBrainFile,
  readingState,
  resolveNotice,
} from "./entry-link-model";
import { SharedEntryModal } from "./modals";

/**
 * A click on a link to another brain's entry opens its copy in the vault
 * when this brain took one, else its page in the browser, else the text
 * its brain shares with this one, to read. Every link Obsidian opens, in
 * reading view and as you edit, goes through `openLinkText`, which would
 * make a file of an address it cannot place; such a link is taken before
 * it gets there, and every other link goes on as ever.
 */
export function followOtherBrainLinks(
  plugin: Plugin,
  openOtherEntry: (address: string) => Promise<void>,
): void {
  const { workspace } = plugin.app;
  const original = workspace.openLinkText;
  const following: typeof original = async (linktext, ...rest) => {
    const address = otherBrainAddress(linktext);
    // A copy taken into this brain is a file in the vault: it opens here.
    if (
      address === undefined ||
      plugin.app.vault.getAbstractFileByPath(otherBrainFile(address)) instanceof
        TFile
    ) {
      return original.call(workspace, linktext, ...rest);
    }
    await openOtherEntry(address);
  };
  workspace.openLinkText = following;
  // Put back as it was, unless something else took it over since.
  plugin.register(() => {
    if (workspace.openLinkText === following) {
      workspace.openLinkText = original;
    }
  });
}

/**
 * Another brain's entry opens as it reads: the vault holds it as its
 * owner wrote it, and an edit would be undone at the next sync.
 */
export function showAsItReads(app: App, path: string): void {
  const leaf = app.workspace.getMostRecentLeaf();
  const reading = leaf ? readingState(path, leaf.getViewState()) : undefined;
  if (leaf && reading) void leaf.setViewState(reading);
}

/**
 * Open another brain's entry: the copy the brain holds, in the vault;
 * its page in the browser; or the text that brain shares with this one,
 * to read. Else say why not.
 */
export async function openOtherEntry(
  app: App,
  engine: SyncEngine | undefined,
  address: string,
): Promise<void> {
  const answer = await engine?.resolve(address, { readable: true });
  if (answer?.status === "copy") {
    const copy = app.vault.getAbstractFileByPath(answer.path);
    if (copy instanceof TFile) {
      await app.workspace.getLeaf().openFile(copy);
      return;
    }
  }
  if (answer?.status === "shared") {
    new SharedEntryModal(app, { address, ...answer }).open();
    return;
  }
  const notice = resolveNotice(address, answer);
  if (notice !== undefined) new Notice(notice);
  if (answer?.status === "found") window.open(answer.url);
}
