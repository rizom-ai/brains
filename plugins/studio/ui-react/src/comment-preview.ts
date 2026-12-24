import type { CommentPassage, CommentThread } from "@brains/contracts";
import { useEffect, useRef, type RefObject } from "react";
import { commentMarks, DRAFT_MARK, selectedPassage } from "./comment-model";

/** Comments on the body: what to mark in it, and what it reports back. */
export interface BodyComments {
  threads: readonly CommentThread[];
  /** The thread in view. */
  active: string | null;
  /** The passage a comment is being written on. */
  draft: CommentPassage | null;
  /** A marked passage was pressed. */
  onActivate: (threadId: string) => void;
  /** The words selected now, as a passage to comment on. */
  onSelect: (passage: CommentPassage | null) => void;
  /** Comment was chosen for the selected words. */
  onBegin: (passage: CommentPassage) => void;
}

const HIGHLIGHT = "studio-comment";
const HIGHLIGHT_ACTIVE = "studio-comment-active";

interface PageText {
  text: string;
  /** Each text node, and where its text starts in `text`. */
  nodes: { node: Text; start: number }[];
}

/** The page's words as one text, as a reader selects them. */
function pageText(host: HTMLElement): PageText {
  const walker = host.ownerDocument.createTreeWalker(host, 4 /* text nodes */);
  const read = (nodes: PageText["nodes"], start: number): PageText["nodes"] => {
    const node = walker.nextNode();
    return node instanceof Text
      ? read([...nodes, { node, start }], start + node.data.length)
      : nodes;
  };
  const nodes = read([], 0);
  return { text: nodes.map(({ node }) => node.data).join(""), nodes };
}

/** Where in the page's one text a place in one of its nodes is. */
function offsetOf(
  page: PageText,
  container: Node,
  offset: number,
): number | undefined {
  const start = page.nodes.find(({ node }) => node === container)?.start;
  return start === undefined ? undefined : start + offset;
}

/** The node and place in it of a place in the page's one text. */
function placeOf(
  page: PageText,
  at: number,
  end: boolean,
): { node: Text; offset: number } | undefined {
  // The end of a passage belongs to the node it ends in, not the next one.
  const found = page.nodes
    .filter(({ start }) => (end ? start < at : start <= at))
    .at(-1);
  if (!found) return undefined;
  const offset = at - found.start;
  return offset <= found.node.data.length
    ? { node: found.node, offset }
    : undefined;
}

function rangeOf(
  host: HTMLElement,
  page: PageText,
  from: number,
  to: number,
): Range | undefined {
  const start = placeOf(page, from, false);
  const end = placeOf(page, to, true);
  if (!start || !end) return undefined;
  const range = host.ownerDocument.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

/** The browser's own way to paint passages without changing the page. */
function highlights(): Map<string, unknown> | undefined {
  const registry: unknown =
    typeof CSS === "undefined" ? undefined : Reflect.get(CSS, "highlights");
  return typeof Highlight !== "undefined" && registry instanceof Map
    ? registry
    : undefined;
}

/**
 * Comments on the page as it reads, where it is not written in: the
 * commented passages are marked, pressing one shows its thread, and selected
 * words can be commented on. The page itself is not changed: the marks are
 * painted over it, in a browser that can; in one that cannot, the threads
 * beside the page still say which words they are about.
 */
export function usePreviewComments(
  host: RefObject<HTMLElement | null>,
  comments: BodyComments | undefined,
): void {
  const latest = useRef(comments);
  useEffect(() => {
    latest.current = comments;
  }, [comments]);
  const threads = comments?.threads;
  const draft = comments?.draft ?? null;
  const active = draft ? DRAFT_MARK : (comments?.active ?? null);
  const shown = useRef(active);

  useEffect(() => {
    const node = host.current;
    if (!node || !threads) return;
    const registry = highlights();
    const paint = (): void => {
      const page = pageText(node);
      const marks = commentMarks(page.text, threads, draft);
      const ranges = marks.flatMap(({ id, from, to }) => {
        const range = rangeOf(node, page, from, to);
        return range ? [{ id, range }] : [];
      });
      const here = ranges.find(({ id }) => id === active)?.range;
      if (registry) {
        registry.set(
          HIGHLIGHT,
          new Highlight(...ranges.map(({ range }) => range)),
        );
        registry.set(HIGHLIGHT_ACTIVE, new Highlight(...(here ? [here] : [])));
      }
      // A thread chosen beside the page brings its passage into sight.
      if (here && shown.current !== active) {
        here.startContainer.parentElement?.scrollIntoView({ block: "nearest" });
      }
      shown.current = active;
    };
    paint();
    // The page is drawn in steps, and again when the entry changes.
    let waiting: ReturnType<typeof requestAnimationFrame> | undefined;
    const observer = new MutationObserver(() => {
      if (waiting !== undefined) return;
      waiting = requestAnimationFrame(() => {
        waiting = undefined;
        paint();
      });
    });
    observer.observe(node, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return (): void => {
      observer.disconnect();
      if (waiting !== undefined) cancelAnimationFrame(waiting);
      registry?.delete(HIGHLIGHT);
      registry?.delete(HIGHLIGHT_ACTIVE);
    };
  }, [host, threads, draft, active]);

  const commented = threads !== undefined;
  useEffect(() => {
    const node = host.current;
    if (!node || !commented) return;
    const doc = node.ownerDocument;
    const select = (): void => {
      const selection = doc.getSelection();
      const range =
        selection && !selection.isCollapsed && selection.rangeCount > 0
          ? selection.getRangeAt(0)
          : null;
      if (!range || !node.contains(range.commonAncestorContainer)) {
        latest.current?.onSelect(null);
        return;
      }
      const page = pageText(node);
      const from = offsetOf(page, range.startContainer, range.startOffset);
      const to = offsetOf(page, range.endContainer, range.endOffset);
      latest.current?.onSelect(
        from === undefined || to === undefined
          ? null
          : (selectedPassage(page.text, { from, to }) ?? null),
      );
    };
    const press = (event: MouseEvent): void => {
      const now = latest.current;
      if (!now || doc.getSelection()?.isCollapsed === false) return;
      const page = pageText(node);
      // A painted passage is no element to press: it is found by where
      // its lines are on the screen.
      const pressed = commentMarks(page.text, now.threads).find(
        ({ from, to }) =>
          [...(rangeOf(node, page, from, to)?.getClientRects() ?? [])].some(
            (box) =>
              event.clientX >= box.left &&
              event.clientX <= box.right &&
              event.clientY >= box.top &&
              event.clientY <= box.bottom,
          ),
      );
      if (pressed) now.onActivate(pressed.id);
    };
    doc.addEventListener("selectionchange", select);
    node.addEventListener("click", press);
    return (): void => {
      doc.removeEventListener("selectionchange", select);
      node.removeEventListener("click", press);
    };
  }, [host, commented]);
}
