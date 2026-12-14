import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import {
  IMPORT_ACCEPT,
  IMPORT_SAYS,
  IMPORT_SCRIPT_PATH,
  PDF_SCRIPT_PATH,
  TIDY_MARKS,
  PDF_WORKER_PATH,
  importScriptResponse,
} from "../src/import";
import { PASTE_FORM } from "../src";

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

  it("sends the outline without its frontmatter, and puts the visitor's back", () => {
    expect(EDITOR_SCRIPT).toContain('fetch("/paperstage/tidy"');
    expect(EDITOR_SCRIPT).toContain(
      "JSON.stringify({ outline, stage: named() })",
    );
    expect(EDITOR_SCRIPT).toContain("replaceAll(untidied)");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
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
      EDITOR_SCRIPT.indexOf("const tidied = (outline) =>"),
      EDITOR_SCRIPT.indexOf("const waitTidied"),
    );
    expect(done).toContain("tidyShow(false)");
    expect(done).toContain("tidyMark(true)");
    expect(done).toContain("importOffer.hidden = false");
    expect(done).not.toContain("importOffer.hidden = true");
  });
});
