import { describe, expect, it } from "bun:test";
import type { EntryLinkResolution } from "@brains/contracts";
import { openOtherBrainEntry, type EntryLinkTab } from "./entry-link-open";

/** A tab as the browser opens it, blank, keeping what is done to it. */
function blankTab(): EntryLinkTab & { closed: boolean } {
  return {
    closed: false,
    opener: {},
    location: { href: "about:blank" },
    document: { title: "", body: { textContent: "" } },
    close(): void {
      this.closed = true;
    },
  };
}

async function opened(
  answer: EntryLinkResolution,
): Promise<{ tab: ReturnType<typeof blankTab>; asked: string[] }> {
  const tab = blankTab();
  const asked: string[] = [];
  await openOtherBrainEntry("@yeehaa.io/post/tea#Steeping", {
    openTab: () => tab,
    resolve: async (address) => {
      asked.push(address);
      return answer;
    },
  });
  return { tab, asked };
}

/**
 * A ⌘-click on a link to another brain's entry in Studio's editor: a tab
 * opens at once, as the click allows, and goes to the entry's page once the
 * brain says where it is.
 */
describe("opening another brain's entry from the editor", () => {
  it("goes to its page, cut off from Studio", async () => {
    const { tab, asked } = await opened({
      status: "found",
      title: "Tea Ceremonies",
      url: "https://yeehaa.io/essays/tea",
    });

    expect(asked).toEqual(["@yeehaa.io/post/tea"]);
    expect(tab.location.href).toBe("https://yeehaa.io/essays/tea");
    expect(tab.opener).toBeNull();
  });

  it("says in the tab why there is no page", async () => {
    const missing = await opened({ status: "not-found" });
    expect(missing.tab.document.body?.textContent).toBe(
      "@yeehaa.io shows no entry @yeehaa.io/post/tea, or not to you.",
    );
    expect(missing.tab.location.href).toBe("about:blank");

    const silent = await opened({ status: "not-answering" });
    expect(silent.tab.document.body?.textContent).toBe(
      "@yeehaa.io does not answer, so @yeehaa.io/post/tea cannot be opened now.",
    );
  });
});
