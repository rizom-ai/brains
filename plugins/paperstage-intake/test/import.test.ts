import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import {
  IMPORT_ACCEPT,
  IMPORT_SAYS,
  IMPORT_SCRIPT_PATH,
  PDF_SCRIPT_PATH,
  SHEET_LOGIC,
  TIDY_MARKS,
  PDF_WORKER_PATH,
  importScriptResponse,
} from "../src/import";
import { PASTE_FORM } from "../src";
import { deckImporter } from "./deck-importer";
import { openEditor, reply } from "./editor-page";

const editor = (draft?: Record<string, string>): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
    ...(draft && { draft }),
  });

describe("importing a deck", () => {
  it("is a way in on the start screen, beside Write it for me", () => {
    const html = editor();
    const start = html.indexOf("data-starter-write");
    const way = html.indexOf("data-import-open");
    const samples = html.indexOf("data-starter-examples");
    expect(start).toBeGreaterThan(0);
    expect(way).toBeGreaterThan(start);
    expect(samples).toBeGreaterThan(way);
    expect(html).toContain(`accept="${IMPORT_ACCEPT}"`);
    expect(html).toContain("data-import-sheet");
    expect(html).toContain("Nothing is uploaded.");
    expect(html).toContain("Pictures aren't brought in yet.");
    expect(html).toContain("export as PowerPoint or PDF");
  });

  it("reads a PDF on Safari too: its streams are made iterable before pdf.js reads one", () => {
    expect(EDITOR_SCRIPT).toContain(
      "ReadableStream.prototype[Symbol.asyncIterator]",
    );
    expect(EDITOR_SCRIPT.indexOf("iterableStreams();")).toBeGreaterThan(
      EDITOR_SCRIPT.indexOf(PDF_SCRIPT_PATH),
    );
  });

  it("is not offered over an outline already being written", () => {
    expect(editor({ markdown: "# Mine\n" })).not.toContain("data-import-open");
  });

  it("has one plain sentence for every way the library can fail, and for a deck too long", () => {
    for (const reason of [
      "locked",
      "scanned",
      "too-big",
      "old-powerpoint",
      "unsupported",
      "no-words",
      "damaged",
      "too-long",
    ])
      expect(IMPORT_SAYS[reason]).toMatch(/^[A-Z].+\.$/);
  });

  it("serves the importer and pdf.js as scripts kept by their content", async () => {
    for (const [path, holds] of [
      [IMPORT_SCRIPT_PATH, "PaperstageImport"],
      [PDF_SCRIPT_PATH, "GlobalWorkerOptions"],
      [PDF_WORKER_PATH, "WorkerMessageHandler"],
    ] as const) {
      const url = new URL(path, "https://paperstage.example");
      const name = url.pathname.split("/").pop() ?? "";
      const response = importScriptResponse(name, new Request(url));
      if (!response) throw new Error(`Nothing served at ${path}`);
      expect(response.headers.get("content-type")).toContain("javascript");
      expect(response.headers.get("cache-control")).toContain("immutable");
      expect(await response.text()).toContain(holds);
    }
    expect(
      importScriptResponse("other.js", new Request("https://x.example")),
    ).toBeUndefined();
  });
});

describe("tidying an imported deck", () => {
  it("is offered on the card over the outline, with a sheet that says it only rearranges", () => {
    const html = editor();
    const card = html.slice(html.indexOf("data-import-offer"));
    expect(card.indexOf("data-tidy-open")).toBeGreaterThan(0);
    expect(card.indexOf("data-tidy-open")).toBeLessThan(
      card.indexOf("data-import-keep"),
    );
    expect(html).toContain("data-tidy-sheet");
    expect(html).toContain("it rearranges, it doesn't rewrite");
    expect(html).toContain("Put mine back");
  });

  it("sends the outline without its frontmatter", async () => {
    const page = await openEditor({
      importer: deckImporter("---\ntitle: From a file\n---\n\n# My deck\n"),
      answers: ({ address }) =>
        address === "/paperstage/tidy" ? reply({ id: "tidy-1" }) : undefined,
    });
    await page.choose({ name: "deck.pptx", size: 10 });
    await page.press("[data-tidy-open]");
    await page.press("[data-tidy-go]");
    expect(page.text.value).toContain("title: From a file");
    expect(
      page.asked.find(({ address }) => address === "/paperstage/tidy")?.body,
    ).toMatchObject({ outline: "# My deck", stage: "paper" });
  });
});

/** A stand-in for an element: what the marks set, and its classes. */
interface Mark {
  hidden: boolean;
  textContent: string;
  classes: Set<string>;
  classList: { toggle(name: string, on: boolean): void };
}

function mark(...classes: string[]): Mark {
  const set = new Set(classes);
  return {
    hidden: false,
    textContent: "",
    classes: set,
    classList: {
      toggle: (name, on) => (on ? set.add(name) : set.delete(name)),
    },
  };
}

type Parts = Record<"line" | "done" | "acts" | "open" | "go" | "undo", Mark>;
type Marks = (parts: Parts, done: boolean) => void;

describe("the card and the sheet once a deck is tidied", () => {
  const tidyMarks: Marks = new Function(`${TIDY_MARKS}; return tidyMarks;`)();
  const parts = (): Parts => ({
    line: mark(),
    done: Object.assign(mark(), { hidden: true }),
    acts: mark(),
    open: mark("ps-btn", "ps-btn--primary", "ps-import-offer__tidy"),
    go: mark("ps-btn", "ps-btn--primary", "ps-btn--big"),
    undo: Object.assign(mark("ps-btn", "ps-btn--secondary"), { hidden: true }),
  });

  it("says Tidied on the card, with Put mine back, and Tidy it no longer the primary anywhere", () => {
    const tidied = parts();
    tidyMarks(tidied, true);
    expect(tidied.line.hidden).toBe(true);
    expect(tidied.done.hidden).toBe(false);
    // The card offers Tidy it into layers no more: Tidied, Put mine back is all it says.
    expect(tidied.acts.hidden).toBe(true);
    expect(tidied.open.classes.has("ps-btn--primary")).toBe(false);
    expect(tidied.open.classes.has("ps-import-offer__tidy")).toBe(false);
    expect(tidied.open.classes.has("ps-btn--quiet")).toBe(true);
    expect(tidied.go.classes.has("ps-btn--primary")).toBe(false);
    expect(tidied.go.classes.has("ps-btn--secondary")).toBe(true);
    expect(tidied.undo.hidden).toBe(false);
  });

  it("offers Tidy it again as the primary once the deck is put back", () => {
    const back = parts();
    tidyMarks(back, true);
    tidyMarks(back, false);
    expect(back.line.hidden).toBe(false);
    expect(back.done.hidden).toBe(true);
    expect(back.acts.hidden).toBe(false);
    expect(back.open.classes.has("ps-btn--primary")).toBe(true);
    expect(back.go.classes.has("ps-btn--primary")).toBe(true);
    expect(back.undo.hidden).toBe(true);
  });

  it("has a Tidied line on the card with its own Put mine back, hidden until then", () => {
    const html = editor();
    const card = html.slice(
      html.indexOf("data-import-offer"),
      html.indexOf("</aside>", html.indexOf("data-import-offer")),
    );
    expect(card).toMatch(
      /<p [^>]*data-tidy-done hidden><b>Tidied\.<\/b> <button[^>]*data-tidy-back[^>]*>Put mine back<\/button><\/p>/,
    );
  });

  it("closes the sheet when the tidied outline is in, and shows the card", () => {
    const done = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf("const tidied = (ask, outline) =>"),
      EDITOR_SCRIPT.indexOf("const waitTidied"),
    );
    expect(done).toContain("tidyShow(false)");
    expect(done).toContain('tidyStep("finish")');
    expect(done).toContain("importOffer.hidden = false");
    expect(done).not.toContain("importOffer.hidden = true");
  });
});

/** A stand-in for a node in the page: its place, and whether it is inert. */
interface Node {
  tagName: string;
  inert: boolean;
  hidden: boolean;
  parentElement: Node | null;
  children: Node[];
  focused: number;
  focus(): void;
}

function node(tagName: string, ...children: Node[]): Node {
  const made: Node = {
    tagName,
    inert: false,
    hidden: false,
    parentElement: null,
    children,
    focused: 0,
    focus: () => {
      made.focused += 1;
    },
  };
  for (const child of children) child.parentElement = made;
  return made;
}

interface Page {
  starter: Node;
  sheet: Node;
  scrim: Node;
  tidy: Node;
  bar: Node;
  form: Node;
  script: Node;
  overlay: Node;
  body: Node;
}

interface SheetLogic {
  inertAround: (over: Node, keep?: Node[]) => () => void;
  sheetModal: (
    sheet: Node,
    scrim: Node,
    behind: Node,
  ) => { open(): boolean; close(): boolean };
}

describe("the import sheet over the start screen", () => {
  const page = (): Page => {
    const starter = node("SECTION");
    const sheet = node("SECTION");
    const scrim = node("DIV");
    const tidy = node("SECTION");
    const bar = node("HEADER");
    const form = node("FORM", bar, starter, sheet, scrim, tidy);
    const script = node("SCRIPT");
    const overlay = node("DIV");
    const editor = node("DIV", form, overlay, script);
    const body = node("BODY", editor);
    return { starter, sheet, scrim, tidy, bar, form, script, overlay, body };
  };
  const logic = (body: Node, active: { current: Node | null }): SheetLogic => {
    const made: SheetLogic = new Function(
      "document",
      `${SHEET_LOGIC}; return { inertAround, sheetModal };`,
    )({
      body,
      get activeElement(): Node | null {
        return active.current;
      },
    });
    return made;
  };

  it("leaves the sheet and its scrim out of what the start screen makes inert", () => {
    const { starter, sheet, scrim, tidy, bar, overlay, script, body } = page();
    const { inertAround } = logic(body, { current: null });
    const letBack = inertAround(starter, [sheet, scrim]);
    expect(starter.inert).toBe(false);
    expect(sheet.inert).toBe(false);
    expect(scrim.inert).toBe(false);
    expect(tidy.inert).toBe(true);
    expect(bar.inert).toBe(true);
    expect(overlay.inert).toBe(true);
    expect(script.inert).toBe(false);
    letBack();
    expect(bar.inert).toBe(false);
    expect(tidy.inert).toBe(false);
  });

  it("makes the start screen behind it inert while open, and gives the focus back on closing", () => {
    const { starter, sheet, scrim, body } = page();
    sheet.hidden = true;
    scrim.hidden = true;
    const opener = node("BUTTON");
    const active: { current: Node | null } = { current: opener };
    const { sheetModal } = logic(body, active);
    const modal = sheetModal(sheet, scrim, starter);
    expect(modal.open()).toBe(true);
    expect(sheet.hidden).toBe(false);
    expect(scrim.hidden).toBe(false);
    expect(starter.inert).toBe(true);
    // Opened again while open, it changes nothing.
    expect(modal.open()).toBe(false);
    active.current = sheet;
    expect(modal.close()).toBe(true);
    expect(sheet.hidden).toBe(true);
    expect(scrim.hidden).toBe(true);
    expect(starter.inert).toBe(false);
    expect(opener.focused).toBe(1);
    // Closed again, nothing more happens.
    expect(modal.close()).toBe(false);
    expect(opener.focused).toBe(1);
  });

  it("puts the file picker in the sheet, where it stays reachable while the start screen is inert", () => {
    const html = editor();
    const sheet = html.slice(
      html.indexOf("data-import-sheet"),
      html.indexOf("</section>", html.indexOf("data-import-sheet")),
    );
    expect(sheet).toContain("data-import-file");
    const start = html.slice(
      html.indexOf("data-starter"),
      html.indexOf("data-import-sheet"),
    );
    expect(start).not.toContain("data-import-file");
  });

  it("closes on Escape, the ×, and the scrim", () => {
    const script = EDITOR_SCRIPT.slice(EDITOR_SCRIPT.indexOf("IMPORT_SAYS"));
    expect(script).toContain('event.key === "Escape"');
    expect(script).toContain(
      'importPart("close")?.addEventListener("click", importHide)',
    );
    expect(script).toContain(
      'importScrim?.addEventListener("click", importHide)',
    );
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});

describe("Tab in an open sheet", () => {
  interface Usable {
    disabled: boolean;
    focused: number;
    closest(): null;
    getClientRects(): unknown[];
    focus(): void;
  }
  const usable = (): Usable => {
    const made: Usable = {
      disabled: false,
      focused: 0,
      closest: (): null => null,
      getClientRects: (): unknown[] => [{}],
      focus: (): void => {
        made.focused += 1;
      },
    };
    return made;
  };
  interface SetUp {
    first: Usable;
    last: Usable;
    sheet: { querySelectorAll(): Usable[]; contains(el: unknown): boolean };
    active: { current: unknown };
    keepFocusIn: (sheet: unknown, event: unknown) => void;
  }
  interface Key {
    key: string;
    shiftKey: boolean;
    prevented: boolean;
    preventDefault(): void;
  }
  const setUp = (): SetUp => {
    const first = usable();
    const last = usable();
    const sheet = {
      querySelectorAll: (): Usable[] => [first, last],
      contains: (el: unknown): boolean => el === first || el === last,
    };
    const active: { current: unknown } = { current: last };
    const keepFocusIn: SetUp["keepFocusIn"] = new Function(
      "document",
      `${SHEET_LOGIC}; return keepFocusIn;`,
    )({
      get activeElement(): unknown {
        return active.current;
      },
    });
    return { first, last, sheet, active, keepFocusIn };
  };
  const key = (shiftKey = false): Key => {
    const event: Key = {
      key: "Tab",
      shiftKey,
      prevented: false,
      preventDefault: (): void => {
        event.prevented = true;
      },
    };
    return event;
  };

  it("goes from the last control back to the first", () => {
    const { first, sheet, keepFocusIn } = setUp();
    const event = key();
    keepFocusIn(sheet, event);
    expect(event.prevented).toBe(true);
    expect(first.focused).toBe(1);
  });

  it("goes back from the first to the last with Shift", () => {
    const { first, last, sheet, active, keepFocusIn } = setUp();
    active.current = first;
    const event = key(true);
    keepFocusIn(sheet, event);
    expect(last.focused).toBe(1);
  });

  it("leaves Tab alone between controls inside", () => {
    const { first, sheet, active, keepFocusIn } = setUp();
    active.current = first;
    const event = key();
    keepFocusIn(sheet, event);
    expect(event.prevented).toBe(false);
  });
});
