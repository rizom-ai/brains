import type { EditorView } from "@codemirror/view";
import { z } from "@brains/utils/zod";
import { useLayoutEffect, useRef } from "react";
import { tabPlace } from "./tab-places";

const position = z.object({
  anchor: z.number().int().nonnegative(),
  offset: z.number(),
  caret: z.number().int().nonnegative(),
});

/** Remember a line and a caret, never text, a selection or keyboard focus.
 * An edit or a new revision must not move the already mounted editor. */
export function useWritingPosition(
  view: EditorView | null,
  revision: string | undefined,
): void {
  const opened = useRef<EditorView | null>(null);
  useLayoutEffect(() => {
    if (!view) return;
    const first = opened.current !== view;
    opened.current = view;
    if (!revision) return;
    const document = view.state.doc;
    const { saved, save } = tabPlace(`writing:${revision}`, position);
    if (
      first &&
      saved &&
      saved.anchor <= view.state.doc.length &&
      saved.caret <= view.state.doc.length
    ) {
      view.dispatch({ selection: { anchor: saved.caret } });
      view.requestMeasure({
        read: (editor) => editor.lineBlockAt(saved.anchor).top + saved.offset,
        write: (top, editor) => {
          editor.scrollDOM.scrollTop = top;
        },
      });
    }
    const remember = (): void => {
      if (view.state.doc !== document || !view.scrollDOM.clientHeight) return;
      const top = view.scrollDOM.scrollTop;
      const line = view.lineBlockAtHeight(top);
      save({
        anchor: line.from,
        offset: top - line.top,
        caret: view.state.selection.main.head,
      });
    };
    window.addEventListener("pagehide", remember);
    return (): void => {
      window.removeEventListener("pagehide", remember);
      remember();
    };
  }, [view, revision]);
}
