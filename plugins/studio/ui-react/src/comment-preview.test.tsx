/** @jsxImportSource react */
import type { CommentPassage, CommentThread } from "@brains/contracts";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act, useRef, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { usePreviewComments } from "./comment-preview";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let selected: (CommentPassage | null)[];

let threads: CommentThread[] = [];
/** What the browser was asked to paint, by name: the words of each range. */
let painted: Map<string, string[]>;

/** A registry as browsers have it: like a map, but not one. */
class Registry {
  set(name: string, highlight: { ranges: Range[] }): void {
    painted.set(
      name,
      highlight.ranges.map((range) => range.toString()),
    );
  }
  delete(name: string): void {
    painted.delete(name);
  }
}
class FakeHighlight {
  ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}

function Page(props: { commented: boolean }): ReactElement {
  const host = useRef<HTMLDivElement | null>(null);
  usePreviewComments(
    host,
    props.commented
      ? {
          threads,
          active: null,
          draft: null,
          onActivate: (): void => undefined,
          onSelect: (passage): void => void selected.push(passage),
          onBegin: (): void => undefined,
        }
      : undefined,
  );
  return (
    <div ref={host} data-page="">
      <p>Doors open at six.</p>
      <p>
        The lanterns go out at <strong>eleven</strong>, before the last ferry.
      </p>
    </div>
  );
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    MutationObserver: windowInstance.MutationObserver,
    Text: windowInstance.Text,
    Highlight: FakeHighlight,
    CSS: { highlights: new Registry() },
  });
  threads = [];
  painted = new Map();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  selected = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  restoreGlobals();
  await windowInstance.happyDOM.close();
});

function words(element: Element | null | undefined): Node {
  const node = element?.firstChild;
  if (!node) throw new Error("No words there");
  return node;
}

async function select(
  from: [Node, number] | null,
  to?: [Node, number],
): Promise<void> {
  const selection = document.getSelection();
  selection?.removeAllRanges();
  if (from && to) {
    const range = document.createRange();
    range.setStart(...from);
    range.setEnd(...to);
    selection?.addRange(range);
  }
  await act(async () => {
    document.dispatchEvent(new Event("selectionchange"));
  });
}

test("words selected on the page are a passage, across its marks", async () => {
  await act(async () => root.render(<Page commented />));
  const second = document.querySelectorAll("p")[1];
  await select(
    [words(second), "The lanterns go ".length],
    [words(second?.querySelector("strong")), "eleven".length],
  );
  expect(selected.at(-1)).toEqual({
    quote: "out at eleven",
    before: "Doors open at six.The lanterns go ",
    after: ", before the last ferry.",
  });
  await select(null);
  expect(selected.at(-1)).toBeNull();
});

test("a commented passage is painted on the page, across its marks", async () => {
  threads = [
    {
      id: "a",
      entityType: "note",
      entityId: "lantern-night",
      // As the entry's Markdown has it, marks and all.
      passage: {
        quote: "go out at **eleven**, before",
        before: "",
        after: "",
      },
      created: "2026-12-24T14:02:00.000Z",
      remarks: [
        {
          by: "noor",
          name: "Noor Reed",
          at: "2026-12-24T14:02:00.000Z",
          text: "Is eleven right?",
        },
      ],
    },
  ];
  await act(async () => root.render(<Page commented />));
  expect(painted.get("studio-comment")).toEqual(["go out at eleven, before"]);
  expect(painted.get("studio-comment-active")).toEqual([]);
});

test("words selected outside the page are no passage", async () => {
  await act(async () => root.render(<Page commented />));
  const outside = document.body.appendChild(document.createElement("p"));
  outside.textContent = "Somewhere else";
  await select([words(outside), 0], [words(outside), 9]);
  expect(selected.at(-1)).toBeNull();
});

test("a page without comments reports nothing", async () => {
  await act(async () => root.render(<Page commented={false} />));
  const first = document.querySelector("p");
  await select([words(first), 0], [words(first), 5]);
  expect(selected).toEqual([]);
});
