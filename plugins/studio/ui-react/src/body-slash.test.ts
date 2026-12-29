import { describe, expect, it } from "bun:test";
import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { SLASH_ITEMS, slashCompletions, slashItemChange } from "./body-slash";

function complete(doc: string): ReturnType<typeof slashCompletions> {
  const state = EditorState.create({ doc, selection: { anchor: doc.length } });
  return slashCompletions(new CompletionContext(state, doc.length, false));
}

describe("the / menu", () => {
  it("opens for a slash that starts a line, and nowhere else", () => {
    expect(complete("/")?.options.map((option) => option.label)).toEqual(
      SLASH_ITEMS.map((item) => item.label),
    );
    expect(complete("  /hea")?.from).toBe(3);
    expect(complete("and/or")).toBeNull();
    expect(complete("Path /usr")).toBeNull();
  });

  it("turns the slash's line into the block chosen", () => {
    const doc = "Intro\n/head";
    const state = EditorState.create({
      doc,
      selection: { anchor: doc.length },
    });
    const heading = SLASH_ITEMS.find((item) => item.label === "Heading");
    if (!heading) throw new Error("Missing Heading");
    const next = state.update(
      slashItemChange(heading, doc.indexOf("/"), doc.length),
    ).state;
    expect(next.doc.toString()).toBe("Intro\n## ");
    expect(next.selection.main.head).toBe(next.doc.length);
  });

  it("inserts a divider, a code block or a table in place of the slash", () => {
    const run = (label: string): string => {
      const state = EditorState.create({ doc: "/", selection: { anchor: 1 } });
      const item = SLASH_ITEMS.find((candidate) => candidate.label === label);
      if (!item) throw new Error(`Missing ${label}`);
      return state.update(slashItemChange(item, 0, 1)).state.doc.toString();
    };
    expect(run("Divider")).toBe("---\n\n");
    expect(run("Code")).toBe("```\n\n```");
    expect(run("Table")).toBe("| Column | Column |\n| --- | --- |\n|  |  |");
  });
});
