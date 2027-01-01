import { describe, expect, it } from "bun:test";
import { EditorSelection, EditorState } from "@codemirror/state";
import {
  blockKindAt,
  insertDivider,
  setBlock,
  toggleInline,
} from "./body-formatting";

function at(doc: string, from: number, to = from): EditorState {
  return EditorState.create({
    doc,
    selection: EditorSelection.range(from, to),
  });
}

function apply(
  state: EditorState,
  spec: ReturnType<typeof toggleInline>,
): { doc: string; selected: string } {
  const next = state.update(spec).state;
  const range = next.selection.main;
  return {
    doc: next.doc.toString(),
    selected: next.sliceDoc(range.from, range.to),
  };
}

describe("inline formatting", () => {
  it("wraps the selection, keeping the words selected", () => {
    expect(
      apply(
        at("Keep it stable.", 8, 14),
        toggleInline(at("Keep it stable.", 8, 14), "**"),
      ),
    ).toEqual({
      doc: "Keep it **stable**.",
      selected: "stable",
    });
  });

  it("unwraps words already wrapped, selected inside or with their marks", () => {
    const inside = at("Keep it **stable**.", 10, 16);
    expect(apply(inside, toggleInline(inside, "**")).doc).toBe(
      "Keep it stable.",
    );
    const whole = at("Keep it **stable**.", 8, 18);
    expect(apply(whole, toggleInline(whole, "**")).doc).toBe("Keep it stable.");
  });

  it("keeps separators outside marks, and keeps the direction and other emphasis", () => {
    let state = at("  First \nNext", 9, 0);
    for (const [mark, expected] of [
      ["**", "**First**"],
      ["*", "***First***"],
      ["**", "*First*"],
      ["*", "First"],
    ] as const) {
      state = state.update(toggleInline(state, mark)).state;
      expect(state.doc.toString()).toBe(`  ${expected} \nNext`);
      expect(state.selection.main.head).toBeLessThan(
        state.selection.main.anchor,
      );
    }
    const all = at("**First** ", 0, 10);
    expect(apply(all, toggleInline(all, "*"))).toEqual({
      doc: "***First*** ",
      selected: "First",
    });
    const whitespace = at(" \t", 0, 2);
    expect(apply(whitespace, toggleInline(whitespace, "**")).doc).toBe(" \t");
  });

  it("with nothing selected, opens a pair to type into", () => {
    const empty = at("Keep it ", 8);
    const next = empty.update(toggleInline(empty, "*")).state;
    expect(next.doc.toString()).toBe("Keep it **");
    expect(next.selection.main.head).toBe(9);
  });
});

describe("blocks", () => {
  it("reads the kind of block the cursor is in", () => {
    expect(blockKindAt(at("## Rules", 4), 4)).toBe("heading");
    expect(blockKindAt(at("- [ ] Read", 7), 7)).toBe("checklist");
    expect(blockKindAt(at("- One", 3), 3)).toBe("bullet");
    expect(blockKindAt(at("3. Three", 4), 4)).toBe("numbered");
    expect(blockKindAt(at("> Quoted", 4), 4)).toBe("quote");
    expect(blockKindAt(at("Plain", 2), 2)).toBe("text");
  });

  it("turns the lines it touches into the kind asked for", () => {
    const doc = "One\nTwo\nThree";
    const all = at(doc, 0, doc.length);
    expect(all.update(setBlock(all, "numbered")).state.doc.toString()).toBe(
      "1. One\n2. Two\n3. Three",
    );
    const heading = at("- Rules", 3);
    expect(
      heading.update(setBlock(heading, "subheading")).state.doc.toString(),
    ).toBe("### Rules");
  });

  it("excludes the untouched boundary line but includes a cursor there", () => {
    const lines = at("One\nTwo\nThree", 8, 0);
    expect(lines.update(setBlock(lines, "heading")).state.doc.toString()).toBe(
      "## One\n## Two\nThree",
    );
    const cursor = at("One\n", 4);
    expect(
      cursor.update(setBlock(cursor, "heading")).state.doc.toString(),
    ).toBe("One\n## ");
  });

  it("turns a block back to text when it is already that kind", () => {
    const quote = at("> Quoted", 4);
    expect(quote.update(setBlock(quote, "quote")).state.doc.toString()).toBe(
      "Quoted",
    );
  });

  it("puts a divider on its own line", () => {
    const state = at("Before", 6);
    const next = state.update(insertDivider(state)).state;
    expect(next.doc.toString()).toBe("Before\n\n---\n\n");
    expect(next.selection.main.head).toBe(next.doc.length);
  });
});
