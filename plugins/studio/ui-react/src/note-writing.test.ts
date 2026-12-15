import { describe, expect, it } from "bun:test";
import { Compartment, EditorState } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import {
  foldNoteHeader,
  noteHeader,
  noteSelection,
  opensWithTitle,
} from "./note-writing";

const header =
  "---\nvisibility: restricted\n# My own fields\nextra: [one, two]\n---\n";
const body = "# Harbor\n\nMeet at noon.";

describe("raw note writing", () => {
  it("identifies the exact original header without serializing it", () => {
    for (const end of ["\n", "\r\n"]) {
      const prefix = header.replaceAll("\n", end);
      expect(noteHeader(prefix + body)).toBe(prefix);
      expect(noteHeader(prefix)).toBe(prefix);
    }
  });

  it("doesn't hide rules, prose, malformed or incomplete blocks", () => {
    for (const text of [
      "---\nA paragraph between rules\n---\nAfter",
      "---\n---\nAfter",
      "---\nvisibility: restricted\n",
      "---\nbroken: [values\n---\nAfter",
      "---\n- list\n---\nAfter",
      body + header,
    ])
      expect(noteHeader(text)).toBe("");
  });

  it("only counts an opening H1 matching the document title as its heading", () => {
    expect(opensWithTitle(body, "Harbor")).toBe(true);
    expect(opensWithTitle("# Harbor", "Harbor")).toBe(true);
    expect(opensWithTitle("\n# Harbor\n\nBody", "Harbor")).toBe(true);
    expect(opensWithTitle("# Harbor\r\n", "Harbor")).toBe(true);
    expect(opensWithTitle(body, "Another title")).toBe(false);
    expect(opensWithTitle("## Harbor", "Harbor")).toBe(false);
    expect(opensWithTitle("Intro\n" + body, "Harbor")).toBe(false);
  });

  it("keeps the header outside Select All, Backspace, and replacement", () => {
    const state = EditorState.create({
      doc: header + body,
      selection: { anchor: header.length },
      extensions: foldNoteHeader(header),
    });
    const selected = state.update({
      selection: { anchor: state.doc.length, head: 0 },
    }).state;
    const { from, to } = selected.selection.main;
    expect(selected.sliceDoc(from, to)).toBe(body);
    expect(
      selected
        .update({ changes: { from, to, insert: "New words" } })
        .state.sliceDoc(),
    ).toBe(header + "New words");
    expect(
      state
        .update({ changes: { from: header.length - 1, to: header.length } })
        .state.sliceDoc(),
    ).toBe(header + body);
    expect(
      state
        .update({ changes: { from: header.length, insert: "Start\n" } })
        .state.sliceDoc(),
    ).toBe(header + "Start\n" + body);
  });

  it("keeps a single undo history through source and writing mode", () => {
    const slot = new Compartment();
    let state = EditorState.create({
      doc: header + body,
      selection: { anchor: header.length },
      extensions: [history(), slot.of(foldNoteHeader(header))],
    });
    state = state.update({
      changes: { from: state.doc.length, insert: " Later." },
    }).state;
    state = state.update({ effects: slot.reconfigure([]) }).state;
    expect(state.sliceDoc()).toBe(header + body + " Later.");
    state = state.update({
      effects: slot.reconfigure(foldNoteHeader(header)),
    }).state;
    expect(
      undo({
        state,
        dispatch: (tr) => {
          state = tr.state;
        },
      }),
    ).toBe(true);
    expect(state.sliceDoc()).toBe(header + body);
  });

  it("maps multiline Ask selections back to the CRLF file", () => {
    const file = (header + body).replaceAll("\n", "\r\n");
    const range = noteSelection(file, {
      from: header.length,
      to: header.length + body.length,
    });
    expect(file.slice(range.from, range.to)).toBe(
      body.replaceAll("\n", "\r\n"),
    );
  });
});
