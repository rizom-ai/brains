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

const THREADS: CommentThread[] = [];

function Page(props: { commented: boolean }): ReactElement {
  const host = useRef<HTMLDivElement | null>(null);
  usePreviewComments(
    host,
    props.commented
      ? {
          threads: THREADS,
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
  });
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
