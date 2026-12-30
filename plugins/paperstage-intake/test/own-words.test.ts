import { describe, expect, it } from "bun:test";
import {
  openEditor,
  reply,
  type Answer,
  type Asked,
  type EditorPageOptions,
} from "./editor-page";
import { deckImporter } from "./deck-importer";

const MINE = "# Mine\n\n## My own screen\n";
const CHANGED = "# The brain's, and mine\n\n## Changed by me\n";
const DECK = "# My deck\n\n## Slide one\n";
const EDIT = "b".repeat(64);
const PUT_BACK = "[data-writer-undo]";

/** A brain that writes another outline each time it is asked, and tidies a deck. */
function brain(more: (asked: Asked) => Answer | undefined = () => undefined): {
  answers: NonNullable<EditorPageOptions["answers"]>;
} {
  let asks = 0;
  return {
    answers: (asked): Answer | undefined => {
      if (asked.method === "POST" && asked.address === "/paperstage/write") {
        asks += 1;
        return reply({ id: `outline-${asks}` });
      }
      if (asked.address.startsWith("/paperstage/write/"))
        return reply({
          status: "written",
          outline: `---\nstage: paper\n---\n\n# Written ${asks}\n`,
        });
      if (asked.method === "POST" && asked.address === "/paperstage/tidy")
        return reply({ id: "tidy-1" });
      if (asked.address.startsWith("/paperstage/tidy/"))
        return reply({ status: "tidied", outline: "# Tidied\n" });
      return more(asked);
    },
  };
}

const importer = deckImporter(DECK);

describe("the visitor's own words, once the brain writes over them", () => {
  it("come back however many times it wrote", async () => {
    const page = await openEditor(brain());
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.write();
    expect(page.text.value).toContain("# Written 1");
    await page.write();
    expect(page.text.value).toContain("# Written 2");
    expect(page.find(PUT_BACK).hidden).toBe(false);
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(MINE);
    expect(page.find(PUT_BACK).hidden).toBe(true);
  });

  it("come back when they were a draft from before a reload", async () => {
    const storage = new Map<string, string>();
    const before = await openEditor({ ...brain(), storage });
    await before.press("[data-starter-own]");
    await before.type(MINE);
    const page = await openEditor({ ...brain(), storage });
    expect(page.text.value).toBe(MINE);
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(MINE);
  });

  it("come back when they were imported", async () => {
    const page = await openEditor({ ...brain(), importer });
    await page.choose({ name: "deck.pptx", size: 10 });
    expect(page.text.value).toBe(DECK);
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(DECK);
  });

  it("come back when they were a made talk, opened to edit", async () => {
    const page = await openEditor({
      ...brain(({ address }) =>
        address === "/paperstage/edit"
          ? reply({ markdown: MINE, version: "v1" })
          : undefined,
      ),
      edit: EDIT,
    });
    expect(page.text.value).toBe(MINE);
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(MINE);
  });

  it("come back each in turn when the visitor changed what was written, and none is lost", async () => {
    const page = await openEditor(brain());
    await page.press("[data-starter-own]");
    await page.type(MINE);
    await page.write();
    await page.type(CHANGED);
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(CHANGED);
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(MINE);
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(CHANGED);
  });

  it("are still there to put back after a reload", async () => {
    const storage = new Map<string, string>();
    const before = await openEditor({ ...brain(), storage });
    await before.press("[data-starter-own]");
    await before.type(MINE);
    await before.write();
    const page = await openEditor({ ...brain(), storage });
    expect(page.text.value).toContain("# Written 1");
    expect(page.find(PUT_BACK).hidden).toBe(false);
    // What the brain wrote is not the visitor's own, before the reload or after.
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(MINE);
    expect(page.find(PUT_BACK).hidden).toBe(true);
  });

  it("are kept in this browser even when it has no room for the older ones", async () => {
    const storage = new Map<string, string>();
    const page = await openEditor({ ...brain(), storage, room: 200 });
    await page.press("[data-starter-own]");
    await page.type(MINE + "x".repeat(60));
    await page.write();
    await page.type(MINE + "y".repeat(60));
    expect(storage.get("paperstage-writing")).toContain("yyyy");
  });

  it("are nothing to put back when all there was is an example", async () => {
    const page = await openEditor(brain());
    await page.press('[data-intent="0"]');
    await page.write();
    expect(page.text.value).toContain("# Written 1");
    expect(page.find(PUT_BACK).hidden).toBe(true);
  });
});

describe("an imported deck, tidied", () => {
  const card = "[data-tidy-back]";

  it("comes back as it came in, with what was written or changed since", async () => {
    const page = await openEditor({ ...brain(), importer });
    await page.choose({ name: "deck.pptx", size: 10 });
    await page.press("[data-tidy-open]");
    await page.press("[data-tidy-go]");
    await page.wait(3000);
    expect(page.text.value).toBe("# Tidied\n");
    await page.type(CHANGED);
    await page.press(card);
    expect(page.text.value).toBe(DECK);
    // What the visitor changed is kept too, for the same button in Write.
    expect(page.find(PUT_BACK).hidden).toBe(false);
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(CHANGED);
  });

  it("comes back from the card after the brain wrote over it too", async () => {
    const page = await openEditor({ ...brain(), importer });
    await page.choose({ name: "deck.pptx", size: 10 });
    await page.press("[data-tidy-open]");
    await page.press("[data-tidy-go]");
    await page.wait(3000);
    await page.write();
    await page.press(PUT_BACK);
    expect(page.text.value).toBe(DECK);
    // The card offers to tidy it again.
    expect(page.find("[data-tidy-done]").hidden).toBe(true);
    expect(page.find("[data-import-acts]").hidden).toBe(false);
  });
});

describe("a talk being edited, back from the link that lets this browser draw", () => {
  it("is not taken for a new talk's draft, and leaves that draft alone", async () => {
    const other = JSON.stringify({
      markdown: "# Another talk\n",
      at: Date.parse("2026-12-10T11:00:00Z"),
    });
    const storage = new Map([
      ["paperstage-writing", other],
      [
        "paperstage-draft",
        JSON.stringify({
          markdown: MINE,
          prompt: "a boat",
          kind: "piece",
          edit: { key: EDIT, version: "v1", secret: "c".repeat(64) },
        }),
      ],
    ]);
    const page = await openEditor({
      ...brain(),
      storage,
      search: "?drawing=ready",
    });
    expect(page.text.value).toBe(MINE);
    await page.type(CHANGED);
    expect(storage.get("paperstage-writing")).toBe(other);
    await page.press('button[type="submit"]');
    expect(page.asked.at(-1)).toMatchObject({
      address: "/paperstage/save",
      body: { key: EDIT, markdown: CHANGED },
    });
  });
});
