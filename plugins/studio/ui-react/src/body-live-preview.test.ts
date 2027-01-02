import { describe, expect, it } from "bun:test";
import { EditorSelection } from "@codemirror/state";
import { createBodyEditorState } from "./body-editor";
import { ensureSyntaxTree } from "@codemirror/language";
import {
  activeLines,
  diagramBlocks,
  entityImageId,
  linkedPage,
  liveMarks,
  tableBlocks,
  type LiveMark,
} from "./body-live-preview";

function marks(doc: string, cursor?: number): LiveMark[] {
  const state = createBodyEditorState(doc);
  const at =
    cursor === undefined
      ? state
      : state.update({ selection: EditorSelection.cursor(cursor) }).state;
  return liveMarks(at, cursor === undefined ? new Set() : activeLines(at));
}

/** What a reader sees: hidden ranges taken out, a bullet drawn as one. */
function shown(doc: string, cursor?: number): string {
  const drawn = marks(doc, cursor).filter(
    (mark) => mark.kind === "hide" || mark.kind === "bullet",
  );
  return drawn
    .sort((left, right) => right.from - left.from)
    .reduce(
      (text, mark) =>
        text.slice(0, mark.from) +
        (mark.kind === "bullet" ? "•" : "") +
        text.slice(mark.to),
      doc,
    );
}

describe("live preview", () => {
  it("hides the marks of headings, emphasis, code and links off the cursor's line", () => {
    expect(shown("## Field rules")).toBe("Field rules");
    expect(shown("Keep it **stable** and *calm*.")).toBe(
      "Keep it stable and calm.",
    );
    expect(shown("Run `bun test` first.")).toBe("Run bun test first.");
    expect(shown("The [release checklist](/docs/release) has the rest.")).toBe(
      "The release checklist has the rest.",
    );
    expect(shown("> Quoted words")).toBe("Quoted words");
    expect(shown("~~gone~~")).toBe("gone");
  });

  it("knows where a link leads, and only follows it to a page", () => {
    const [found] = marks(
      "See [Board](/chat?room=%21b&message=%241) again.",
    ).filter(({ kind }) => kind === "link");
    expect(found?.href).toBe("/chat?room=%21b&message=%241");
    const base = "https://brain.example/studio/entities/note/x";
    expect(linkedPage("/chat?room=%21b", base)).toBe(
      "https://brain.example/chat?room=%21b",
    );
    expect(linkedPage("https://rizom.ai/a", base)).toBe("https://rizom.ai/a");
    for (const href of ["javascript:alert(1)", "data:text/html,x", "", "a/b"])
      expect(linkedPage(href, base)).toBeUndefined();
  });

  it("shows the marks on the line being written, and only there", () => {
    const doc = "## Field rules\n\nKeep it **stable**.";
    const onSecond = doc.indexOf("stable");
    expect(shown(doc, onSecond)).toBe("Field rules\n\nKeep it **stable**.");
    expect(shown(doc, 2)).toBe("## Field rules\n\nKeep it stable.");
  });

  it("draws bullets, checkboxes and rules in place of their marks", () => {
    const doc = "- One gutter\n- [x] Written\n- [ ] Read back\n\n---\n";
    const kinds = marks(doc).map((mark) => mark.kind);
    expect(kinds).toContain("bullet");
    expect(kinds).toContain("rule");
    const tasks = marks(doc).filter((mark) => mark.kind === "task");
    expect(tasks.map((task) => task.checked)).toEqual([true, false]);
    // A checklist item shows its box, not a bullet before it.
    expect(shown(doc)).toBe(
      "• One gutter\n[x] Written\n[ ] Read back\n\n---\n",
    );
  });

  it("draws an image as itself, and leaves ordered lists as written", () => {
    const doc = "![Sensor wall](entity://image/sensor-wall)";
    const images = marks(doc).filter((mark) => mark.kind === "image");
    expect(images).toEqual([
      {
        from: 0,
        to: doc.length,
        kind: "image",
        src: "entity://image/sensor-wall",
        alt: "Sensor wall",
      },
    ]);
    // On the line being written, the image is its Markdown.
    expect(marks(doc, 3).filter((mark) => mark.kind === "image")).toEqual([]);
    expect(shown("1. First\n2. Second")).toBe("1. First\n2. Second");
  });

  it("reads an entity image by its id", () => {
    expect(entityImageId("entity://image/sensor-wall")).toBe("sensor-wall");
    expect(entityImageId("https://example.org/wall.png")).toBeNull();
    expect(entityImageId("entity://image/100%")).toBe("100%");
  });

  it("never changes the document: it only decides what to draw", () => {
    const doc = "## A\n\n**b** [c](d)\n- [ ] e";
    const state = createBodyEditorState(doc);
    liveMarks(state, new Set());
    expect(state.doc.toString()).toBe(doc);
  });
});

describe("tables and code in the writing", () => {
  const doc =
    "Intro\n\n| Surface | Records |\n| --- | ---: |\n| Library | 54 |\n\nAfter";

  it("draws a table as a table while the cursor is elsewhere", () => {
    const state = createBodyEditorState(doc);
    const tables = tableBlocks(state);
    expect(tables).toHaveLength(1);
    expect(tables[0]?.rows).toEqual([
      ["Surface", "Records"],
      ["Library", "54"],
    ]);
    expect(tables[0]?.align).toEqual(["left", "right"]);
  });

  it("shows the table's Markdown while the cursor is in it", () => {
    const state = createBodyEditorState(doc);
    const inside = state.update({
      selection: EditorSelection.cursor(doc.indexOf("Library")),
    }).state;
    expect(tableBlocks(inside)).toHaveLength(0);
  });

  it("reads fenced code in its own language", () => {
    const doc = "```ts\nconst page = 25;\n```";
    const state = createBodyEditorState(doc);
    const tree = ensureSyntaxTree(state, state.doc.length, 1000);
    // The code is parsed as TypeScript, nested in the Markdown.
    expect(tree?.resolveInner(doc.indexOf("page") + 1, 1).name).toBe(
      "VariableDefinition",
    );
  });
});

describe("code fences", () => {
  it("draws a fenced block's fences and language away off the cursor's line", () => {
    const doc = "```ts\nconst page = 25;\n```";
    const state = createBodyEditorState(doc);
    const hidden = liveMarks(state, new Set())
      .filter((mark) => mark.kind === "hide")
      .map((mark) => doc.slice(mark.from, mark.to));
    expect(hidden).toEqual(["```", "ts", "```"]);
  });
});

describe("diagrams in the writing", () => {
  const chart = "flowchart LR\n  A --> B";
  const doc = `Before\n\n\`\`\`mermaid\n${chart}\n\`\`\`\n\nAfter`;
  const sources = (text: string, cursor = 0): string[] => {
    const state = createBodyEditorState(text);
    return diagramBlocks(
      state.update({ selection: EditorSelection.cursor(cursor) }).state,
    ).map(({ source }) => source);
  };

  it("draws a diagram whole, and opens its text where the cursor is", () => {
    expect(sources(doc)).toEqual([chart]);
    expect(sources(doc, doc.indexOf("A -->"))).toEqual([]);
    // Its lines are not styled as code underneath the drawing.
    expect(marks(doc)).toEqual([]);
  });

  it("leaves other code, an unfinished block and one in a list as they are", () => {
    expect(sources("x\n\n```ts\na\n```")).toEqual([]);
    expect(sources(`x\n\n\`\`\`mermaid\n${chart}`)).toEqual([]);
    expect(sources("x\n\n- a\n\n  ```mermaid\n  A\n  ```")).toEqual([]);
    expect(sources("x\n\n```mermaid\n\n```")).toEqual([]);
  });
});
