import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Transaction,
} from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";

/** A commented passage in the text, and the thread that is about it. */
export interface CommentMark {
  id: string;
  from: number;
  to: number;
}

/** What the page marks: the passages, and the thread in view. */
export interface CommentMarks {
  marks: readonly CommentMark[];
  active: string | null;
}

/** Asked on the editor when a marked passage is pressed; `detail.id` is its thread. */
export const OPEN_COMMENT_EVENT = "studio:open-comment";

const setCommentMarks = StateEffect.define<CommentMarks>();

function drawn({ marks, active }: CommentMarks, length: number): DecorationSet {
  return Decoration.set(
    marks
      .filter(({ from, to }) => from >= 0 && from < to && to <= length)
      .map(({ id, from, to }) =>
        Decoration.mark({
          class: id === active ? "cm-comment cm-comment-active" : "cm-comment",
          attributes: { "data-comment-thread": id },
        }).range(from, to),
      ),
    true,
  );
}

/**
 * The passages people commented on, marked in the writing. Where they are
 * is found from their words outside the editor and handed in; between two
 * findings the marks move with what is typed around them.
 */
const commentMarkField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value: DecorationSet, transaction: Transaction): DecorationSet {
    const set = transaction.effects.find((effect) =>
      effect.is(setCommentMarks),
    );
    if (set) return drawn(set.value, transaction.newDoc.length);
    return transaction.docChanged ? value.map(transaction.changes) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export const commentMarkExtension: Extension = [
  commentMarkField,
  EditorView.domEventHandlers({
    click: (event, view): false => {
      const pressed =
        event.target instanceof Element
          ? event.target.closest("[data-comment-thread]")
          : null;
      const id = pressed?.getAttribute("data-comment-thread");
      // Pressing a passage shows its thread; dragging over it selects words.
      if (id && view.state.selection.main.empty) {
        view.dom.dispatchEvent(
          new CustomEvent(OPEN_COMMENT_EVENT, {
            bubbles: true,
            detail: { id },
          }),
        );
      }
      return false;
    },
  }),
];

/** The change that marks these passages. */
export function markComments(next: CommentMarks): StateEffect<CommentMarks> {
  return setCommentMarks.of(next);
}

/** Mark these passages, and bring the thread in view into sight. */
export function showCommentMarks(
  view: EditorView,
  next: CommentMarks,
  reveal: boolean,
): void {
  const at = reveal
    ? next.marks.find(({ id }) => id === next.active)?.from
    : undefined;
  view.dispatch({
    effects: [
      markComments(next),
      ...(at !== undefined && at <= view.state.doc.length
        ? [EditorView.scrollIntoView(at, { y: "nearest", yMargin: 96 })]
        : []),
    ],
  });
}

/** The marked passages of a state, for tests and the curious. */
export function commentMarksOf(state: EditorState): CommentMark[] {
  const found: CommentMark[] = [];
  state
    .field(commentMarkField)
    .between(0, state.doc.length, (from, to, mark) => {
      const id: unknown = mark.spec.attributes?.["data-comment-thread"];
      if (typeof id === "string") found.push({ id, from, to });
    });
  return found;
}
