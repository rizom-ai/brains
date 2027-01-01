import { describe, expect, it } from "bun:test";
import { Compartment, EditorState } from "@codemirror/state";
import { StudioNoteDrafts } from "./studio-note-drafts";
import { history, undo } from "@codemirror/commands";
import {
  foldNoteHeader,
  noteCardAction,
  noteHeader,
  noteSelection,
  opensWithTitle,
} from "./note-writing";

const header =
  "---\nvisibility: restricted\n# My own fields\nextra: [one, two]\n---\n";
const body = "# Harbor\n\nMeet at noon.";

describe("raw note writing", () => {
  it("only hands a saved note to the Board on request, without metadata or a repeated heading", () => {
    const drafts = new StudioNoteDrafts();
    const note = {
      id: "harbor",
      contentHash: "abc",
      body: "---\nprivateKey: not-card-text\n---\n" + body,
      frontmatter: { visibility: "shared" },
    };
    let visits = 0;
    const action = (
      visibility: string,
      dirty = false,
    ): ReturnType<typeof noteCardAction> =>
      noteCardAction(
        { ...note, frontmatter: { visibility } },
        "Harbor",
        dirty,
        drafts,
        () => {
          visits++;
        },
        "document",
      );
    expect(action("restricted")).toBeUndefined();
    expect(action("unknown")).toBeUndefined();
    expect(action("shared", true)).toEqual({
      label: "Save note before creating a task",
    });
    const menu = action("shared");
    expect(menu?.label).toBe("Create task from note");
    expect(drafts.hasDrafts()).toBe(false);
    menu?.open?.();
    expect(visits).toBe(1);
    expect(drafts.readNewCard().fields).toEqual({
      title: "Harbor",
      text: "Meet at noon.",
    });
    expect(drafts.readNewCard().source).toMatchObject({
      id: "harbor",
      hash: "abc",
      visibility: "shared",
    });
    expect(action("public")?.label).toBe("Resume unfinished task");
  });
  it("gives a card the same writing a post starts from", () => {
    const card = (noteBody: string): unknown => {
      const drafts = new StudioNoteDrafts();
      noteCardAction(
        {
          id: "harbor",
          contentHash: "abc",
          body: noteBody,
          frontmatter: { visibility: "shared" },
        },
        "Harbor",
        false,
        drafts,
        () => {},
        "document",
      )?.open?.();
      return drafts.readNewCard().fields["text"];
    };
    expect(
      card(
        "---\n---\n# Harbor\n\nNoon.\n\n## Source\n\n[Open the Inbox item](entity://inbox-item/m1)",
      ),
    ).toBe("Noon.");
    expect(
      noteCardAction(
        {
          id: "harbor",
          contentHash: "abc",
          body: "---\nprivateKey: unfinished",
          frontmatter: { visibility: "shared" },
        },
        "Harbor",
        false,
        new StudioNoteDrafts(),
        () => {},
        "document",
      ),
    ).toEqual({ label: "Check the note's opening frontmatter first" });
  });
  // A note in a grouping is edited as its body: whatever it opens with is
  // writing, never a header to cut or refuse.
  it.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])("gives a card a body that opens with %s whole", (_case, noteBody) => {
    const drafts = new StudioNoteDrafts();
    noteCardAction(
      {
        id: "harbor",
        contentHash: "abc",
        body: noteBody,
        frontmatter: { visibility: "shared" },
      },
      "Harbor",
      false,
      drafts,
      () => {},
      "body",
    )?.open?.();

    expect(drafts.readNewCard().fields["text"]).toBe(noteBody);
  });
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
    expect(opensWithTitle("# The *old* harbor", "The old harbor")).toBe(true);
    expect(opensWithTitle("# The *old* harbor", "The *old* harbor")).toBe(true);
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
