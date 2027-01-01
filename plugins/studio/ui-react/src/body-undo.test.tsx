/** @jsxImportSource react */
import { isolateHistory } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { installDomGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BodyEditor } from "./body-editor";

/**
 * Undo in a saved entry, as its page drives it: what is typed is saved, and
 * what someone else saves comes in as the next saved text.
 */

let page: Window;
let restore: () => void;
let host: HTMLDivElement;
let root: Root;
/** The text the page holds, and whether it is the stored one. */
let body: string;
let stored: boolean;
/** Each text the editor told its page about. */
let told: string[];

const view = (): EditorView => {
  const found = EditorView.findFromDOM(host);
  if (!found) throw new Error("No writing");
  return found;
};
const text = (): string => view().state.doc.toString();

const draw = (): Promise<void> =>
  act(async () =>
    root.render(
      <BodyEditor
        value={body}
        revision={stored ? body : undefined}
        mode="write"
        onChange={(next) => {
          told.push(next);
          body = next;
          stored = false;
        }}
        onModeChange={() => {}}
      />,
    ),
  );

/** One step of writing: `cut` gives way to `words`. */
async function write(words: string, cut = "", at?: number): Promise<void> {
  const from = cut ? text().indexOf(cut) : (at ?? text().length);
  await act(async () =>
    view().dispatch({
      changes: { from, to: from + cut.length, insert: words },
      selection: { anchor: from + words.length },
      userEvent: words ? "input.type" : "delete.backward",
      annotations: isolateHistory.of("full"),
    }),
  );
  await draw();
}

/** The entry is stored, and reads as it was stored. */
async function saved(as = body): Promise<void> {
  body = as;
  stored = true;
  await draw();
  told = [];
}

async function press(key: string): Promise<void> {
  await act(async () =>
    view().contentDOM.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await draw();
}
const undo = (): Promise<void> => press("z");
const redo = (): Promise<void> => press("y");

beforeEach(async () => {
  page = new Window({ url: "https://studio.test/studio" });
  restore = installDomGlobals(page, {
    InputEvent: page.InputEvent,
    KeyboardEvent: page.KeyboardEvent,
    MutationObserver: page.MutationObserver,
    ResizeObserver: page.ResizeObserver,
    NodeFilter: page.NodeFilter,
    requestAnimationFrame: page.requestAnimationFrame.bind(page),
    cancelAnimationFrame: page.cancelAnimationFrame.bind(page),
    getComputedStyle: page.getComputedStyle.bind(page),
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  body = "Notes.";
  stored = true;
  told = [];
  await draw();
});
afterEach(async () => {
  await act(async () => root.unmount());
  await page.happyDOM.abort();
  page.close();
  restore();
});

describe("undo after someone else saved the entry", () => {
  const typed = " The meeting is on Tuesday at noon in the small room.";
  const theirs = "Notes. We meet Thursday at three in the town hall instead.";

  it("leaves the words that took the place of yours", async () => {
    await write(typed);
    await saved();
    await saved(theirs);

    await undo();

    expect(text()).toBe(theirs);
    expect(told).toEqual([]);

    await redo();

    expect(text()).toBe(theirs);
  });

  it("leaves them when undo comes from the browser's menu", async () => {
    await write(typed);
    await saved();
    await saved(theirs);

    await act(async () =>
      view().contentDOM.dispatchEvent(
        new InputEvent("beforeinput", {
          inputType: "historyUndo",
          bubbles: true,
          cancelable: true,
        }),
      ),
    );

    expect(text()).toBe(theirs);
  });

  it("does not put words you took out into what they wrote instead", async () => {
    await write(typed);
    await write("", " at noon");
    await write("Friday", "Tuesday");
    await saved();
    await saved(theirs);

    await undo();

    expect(text()).toBe(theirs);
    expect(told).toEqual([]);
  });

  it("leaves your sentence as they shortened it", async () => {
    await write(typed);
    await saved();
    await saved("Notes. The meeting is on Tuesday.");

    await undo();
    expect(text()).toBe("Notes. The meeting is on Tuesday.");

    await redo();
    expect(text()).toBe("Notes. The meeting is on Tuesday.");
  });

  it.each(["\n", " "])(
    "leaves a changed sentence even when both versions appear elsewhere, separated by %j",
    async (separator) => {
      const rest = ["Bob packed tea.", "Bob packed milk."];
      await saved(["Alice packed tea.", ...rest].join(separator));
      await write("milk", "tea");
      await saved();
      const revised = ["Bob packed milk.", ...rest].join(separator);
      await saved(revised);

      await undo();

      expect(text()).toBe(revised);
      expect(told).toEqual([]);
    },
  );

  it("does not redo a change on the strength of another sentence", async () => {
    await saved("Alice packed tea.\nBob packed tea.\nBob packed milk.");
    await write("milk", "tea");
    await undo();
    await saved();
    const revised = "Bob packed tea.\nBob packed tea.\nBob packed milk.";
    await saved(revised);

    await redo();

    expect(text()).toBe(revised);
    expect(told).toEqual([]);
  });

  it("undoes the right copy when another writer changes a different sentence", async () => {
    await saved("Alice packed tea. Alice packed milk. Bring lunch.");
    await write("milk", "tea");
    await saved();
    await saved("Alice packed milk. Alice packed milk. Bring fruit.");

    await undo();
    expect(text()).toBe("Alice packed tea. Alice packed milk. Bring fruit.");
    await redo();
    expect(text()).toBe("Alice packed milk. Alice packed milk. Bring fruit.");
  });

  it("takes out your sentence, and gives it back, beside one they changed", async () => {
    await write(" Bring tea.");
    await saved();
    await saved("Short notes of May. Bring tea.");

    await undo();
    expect(text()).toBe("Short notes of May.");

    await redo();
    expect(text()).toBe("Short notes of May. Bring tea.");
  });

  it("takes out the paragraph you began below one they changed", async () => {
    await write("\n\nBring tea.");
    await saved();
    await saved("Short notes of May.\n\nBring tea.");

    await undo();

    expect(text()).toBe("Short notes of May.");
  });

  it("goes on to your step before it, where that one still stands", async () => {
    await write("\n\nBring tea.");
    await write(typed, "", "Notes.".length);
    await saved();
    await saved(`${theirs}\n\nBring tea.`);

    await undo();
    expect(text()).toBe(theirs);

    await redo();
    expect(text()).toBe(`${theirs}\n\nBring tea.`);

    await redo();
    expect(text()).toBe(`${theirs}\n\nBring tea.`);
  });

  it("undoes what you then write in their words", async () => {
    await write(typed);
    await saved();
    await saved(theirs);
    await write("four", "three");

    await undo();
    expect(text()).toBe(theirs);

    await redo();
    expect(text()).toBe(theirs.replace("three", "four"));

    await undo();
    await undo();
    expect(text()).toBe(theirs);
  });

  it("does not bring back an undone step into a sentence they rewrote", async () => {
    await write(typed);
    await write(
      " sharp",
      "",
      "Notes. The meeting is on Tuesday at noon".length,
    );
    await undo();
    await saved();
    await saved(theirs);

    await redo();

    expect(text()).toBe(theirs);
  });
});

describe("undo of words composed with an input method", () => {
  /** What is composed so far, in place of what was before. */
  async function compose(words: string, over = ""): Promise<void> {
    const to = text().length;
    await act(async () =>
      view().dispatch({
        changes: { from: to - over.length, to, insert: words },
        userEvent: over ? "input.type.compose" : "input.type.compose.start",
      }),
    );
  }

  it("takes them out together, and gives them back, beside a changed sentence", async () => {
    await compose("に");
    await compose("にほ", "に");
    await compose("日本。", "にほ");
    await draw();
    await saved();
    await saved("Short notes of May.日本。");

    await undo();
    expect(text()).toBe("Short notes of May.");

    await redo();
    expect(text()).toBe("Short notes of May.日本。");
  });

  it("leaves the words that took their place", async () => {
    await compose("会議は");
    await compose("会議は火曜日です。", "会議は");
    await draw();
    await saved();
    await saved("Notes.会合は木曜日です。");

    await undo();

    expect(text()).toBe("Notes.会合は木曜日です。");
  });
});

describe("undo across your own saves", () => {
  it("gives back each step, and takes it again", async () => {
    await write(" Bring tea.");
    await saved();
    await write("coffee", "tea");
    await saved();

    await undo();
    expect(text()).toBe("Notes. Bring tea.");
    await undo();
    expect(text()).toBe("Notes.");

    await redo();
    await redo();
    expect(text()).toBe("Notes. Bring coffee.");
  });

  it("works where the stored text lost the spaces at its end", async () => {
    await write(" Bring tea. ");
    await saved("Notes. Bring tea.");

    await undo();
    expect(text().trim()).toBe("Notes.");

    await redo();
    expect(text().trim()).toBe("Notes. Bring tea.");
  });
});
