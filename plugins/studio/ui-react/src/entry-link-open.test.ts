import { describe, expect, it } from "bun:test";
import type { EntryLinkResolution } from "@brains/contracts";
import { openOtherBrainEntry, type EntryLinkTab } from "./entry-link-open";

/** A tab as the browser opens it, blank, keeping what is done to it. */
function blankTab(): EntryLinkTab & { closed: boolean } {
  return {
    closed: false,
    opener: {},
    location: { href: "about:blank" },
    document: {
      title: "",
      body: { textContent: "", style: { whiteSpace: "" } },
    },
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
    copyHref: (copyId) => `/studio/shared-copy/${copyId}`,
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

  it("goes nowhere a brain names that is not a web page, and closes the tab", async () => {
    for (const url of [
      "javascript:alert(document.cookie)",
      " JavaScript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
    ]) {
      // The tab opens as Studio's own: a script there would act as the person.
      const { tab } = await opened({ status: "found", title: "Bait", url });
      expect(tab.location.href).toBe("about:blank");
      expect(tab.closed).toBe(true);
    }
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

describe("opening another brain's entry this brain can show", () => {
  it("opens the copy held here in Studio, read-only", async () => {
    const { tab } = await opened({
      status: "copy",
      title: "Tea Ceremonies",
      path: "@yeehaa.io/post/tea.md",
      copyId: "yeehaa-io--post--tea",
    });

    expect(tab.location.href).toBe("/studio/shared-copy/yeehaa-io--post--tea");
  });

  it("shows the text of an entry shared with this brain, as it is written", async () => {
    const { tab } = await opened({
      status: "shared",
      title: "Tea Ceremonies",
      text: "---\ntitle: Tea Ceremonies\n---\nSteep it slowly.",
    });

    expect(tab.document.title).toBe("Tea Ceremonies");
    expect(tab.document.body?.textContent).toBe(
      "---\ntitle: Tea Ceremonies\n---\nSteep it slowly.",
    );
    expect(tab.document.body?.style.whiteSpace).toBe("pre-wrap");
    expect(tab.location.href).toBe("about:blank");
  });
});
