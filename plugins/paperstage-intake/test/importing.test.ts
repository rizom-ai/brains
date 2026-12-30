import { describe, expect, it } from "bun:test";
import { IMPORT_SAYS } from "../src/import";
import { deckImporter } from "./deck-importer";
import {
  openEditor,
  reply,
  type EditorPage,
  type Importer,
} from "./editor-page";

const DECK = "# My deck\n\n## Slide one\n";
const said = (page: EditorPage): string => page.said("[data-import-said]");

describe("importing a deck when what reads it did not load", () => {
  it("says so, and loads it again for the next file", async () => {
    let loads = 0;
    const page = await openEditor({
      loads: () => {
        loads += 1;
        return loads === 1 ? undefined : deckImporter(DECK);
      },
    });
    await page.choose({ name: "deck.pptx", size: 10 });
    expect(page.shown("[data-import-failed]")).toBe(true);
    expect(said(page)).toBe(IMPORT_SAYS["not-loaded"] ?? "");
    await page.choose({ name: "deck.pptx", size: 10 });
    expect(page.text.value).toBe(DECK);
    expect(loads).toBe(2);
  });

  it("does not call a PDF damaged when what reads PDFs did not load", async () => {
    // As the library does: whatever goes wrong inside is a damaged file.
    const importer: Importer = {
      maxBytes: 100,
      importDeck: (_bytes, { pdfjs }) =>
        pdfjs().then(
          () => ({ status: "failed", reason: "no-words" }),
          () => ({ status: "failed", reason: "damaged" }),
        ),
    };
    const page = await openEditor({ importer });
    await page.choose({ name: "deck.pdf", size: 10 });
    expect(said(page)).toBe(IMPORT_SAYS["not-loaded"] ?? "");
  });
});

describe("an answer about a file that is no longer the one", () => {
  it("does not open the sheet again once it is closed", async () => {
    let load: (importer: Importer) => void = () => {};
    const page = await openEditor({
      loads: () =>
        new Promise<Importer>((resolve) => {
          load = resolve;
        }),
    });
    await page.choose({ name: "huge.pptx", size: 1000 });
    expect(page.shown("[data-import-sheet]")).toBe(true);
    await page.press("[data-import-close]");
    load(deckImporter(DECK));
    await page.wait(0);
    expect(page.shown("[data-import-sheet]")).toBe(false);
  });

  it("does not take the place of the file chosen after it", async () => {
    let load: (importer: Importer) => void = () => {};
    const page = await openEditor({
      loads: () =>
        new Promise<Importer>((resolve) => {
          load = resolve;
        }),
    });
    await page.choose({ name: "huge.pptx", size: 1000 });
    await page.choose({ name: "deck.pptx", size: 10 });
    load(deckImporter(DECK));
    await page.wait(0);
    expect(page.text.value).toBe(DECK);
    expect(page.shown("[data-import-sheet]")).toBe(false);
  });

  it("is still given for the file that is", async () => {
    const page = await openEditor({ importer: deckImporter(DECK) });
    await page.choose({ name: "huge.pptx", size: 1000 });
    expect(said(page)).toBe(IMPORT_SAYS["too-big"] ?? "");
    await page.press("[data-import-close]");
    expect(page.shown("[data-import-sheet]")).toBe(false);
    await page.choose({ name: "deck.pptx", size: 10 });
    expect(page.text.value).toBe(DECK);
  });
});

describe("a deck kept as it is", () => {
  const tidying = (): Promise<EditorPage> =>
    openEditor({
      importer: deckImporter(DECK),
      answers: ({ address, method }) => {
        if (address === "/paperstage/tidy" && method === "POST")
          return reply({ id: "tidy-1" });
        return address === "/paperstage/tidy/tidy-1"
          ? reply({ status: "tidied", outline: "# Tidied\n" })
          : undefined;
      },
    });

  it("stays so when the tidied one comes after all", async () => {
    const page = await tidying();
    await page.choose({ name: "deck.pptx", size: 10 });
    await page.press("[data-tidy-open]");
    await page.press("[data-tidy-go]");
    await page.press("[data-tidy-close]");
    await page.press("[data-import-keep]");
    await page.wait(10_000);
    expect(page.text.value).toBe(DECK);
    expect(page.shown("[data-import-offer]")).toBe(false);
  });

  it("does not get the tidied one of the deck before it", async () => {
    let decks = 0;
    let asks = 0;
    const page = await openEditor({
      importer: {
        maxBytes: 100,
        importDeck: async () => {
          decks += 1;
          const outline = `# Deck ${decks}\n`;
          return {
            status: "read",
            deck: { outline, slides: 1, notes: 0, pictures: 0 },
          };
        },
      },
      answers: ({ address, method }) => {
        if (address === "/paperstage/tidy" && method === "POST") {
          asks += 1;
          return reply({ id: `tidy-${asks}` });
        }
        // The first deck's comes while the second's is still worked on.
        if (address === "/paperstage/tidy/tidy-1")
          return asks === 1
            ? reply({ status: "tidying" })
            : reply({ status: "tidied", outline: "# Deck 1, tidied\n" });
        return address === "/paperstage/tidy/tidy-2"
          ? reply({ status: "tidying" })
          : undefined;
      },
    });
    const tidyOne = async (): Promise<void> => {
      await page.choose({ name: "deck.pptx", size: 10 });
      await page.press("[data-tidy-open]");
      await page.press("[data-tidy-go]");
    };
    await tidyOne();
    await page.press("[data-tidy-close]");
    await page.press("[data-import-keep]");
    await tidyOne();
    await page.wait(10_000);
    expect(page.text.value).toBe("# Deck 2\n");
    expect(page.said("[data-tidy-said]")).toContain("Tidying");
  });

  it("is tidied when it was not kept as it is", async () => {
    const page = await tidying();
    await page.choose({ name: "deck.pptx", size: 10 });
    await page.press("[data-tidy-open]");
    await page.press("[data-tidy-go]");
    await page.wait(3_000);
    expect(page.text.value).toBe("# Tidied\n");
    expect(page.shown("[data-tidy-back]")).toBe(true);
  });
});
