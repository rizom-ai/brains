import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Transaction,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";

/** A commented passage in a note's text, and the thread that is about it. */
export interface CommentMark {
  id: string;
  from: number;
  to: number;
}

/** What an editor marks: the passages, and the thread being looked at. */
export interface CommentMarks {
  marks: readonly CommentMark[];
  active: string | undefined;
}

/** What the marking tells whoever feeds it. */
export interface CommentMarkHooks {
  /** A marked passage was pressed: its thread, and the editor it is in. */
  press(threadId: string, view: EditorView): void;
  /** An editor came to be, and went. */
  opened(view: EditorView): void;
  closed(view: EditorView): void;
  /** The text of an editor changed: its passages may be elsewhere now. */
  edited(view: EditorView): void;
}

export interface CommentMarking {
  /** What Obsidian's editors are extended with. */
  extension: Extension;
  /** The change that marks these passages in an editor. */
  mark(next: CommentMarks): StateEffect<CommentMarks>;
  /** The marked passages of an editor's state. */
  marksOf(state: EditorState): (CommentMark & { active: boolean })[];
}

const THREAD = "data-rizom-brain-comment";
const MARKED = "rizom-brain-comment";
const LOOKED_AT = "rizom-brain-comment-active";

/**
 * The passages people commented on, marked in the note as it is edited.
 * Where they are is found from their words outside the editor and handed
 * in; between two findings the marks move with what is typed around them.
 * Made when the plugin loads, not before: CodeMirror is Obsidian's own.
 */
export function commentMarking(hooks: CommentMarkHooks): CommentMarking {
  const set = StateEffect.define<CommentMarks>();

  const drawn = (
    { marks, active }: CommentMarks,
    length: number,
  ): DecorationSet =>
    Decoration.set(
      marks
        .filter(({ from, to }) => from >= 0 && from < to && to <= length)
        .map(({ id, from, to }) =>
          Decoration.mark({
            class: id === active ? `${MARKED} ${LOOKED_AT}` : MARKED,
            attributes: { [THREAD]: id },
          }).range(from, to),
        ),
      true,
    );

  const field = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(value: DecorationSet, transaction: Transaction): DecorationSet {
      const told = transaction.effects.find((effect) => effect.is(set));
      if (told) return drawn(told.value, transaction.newDoc.length);
      return transaction.docChanged ? value.map(transaction.changes) : value;
    },
    provide: (itself) => EditorView.decorations.from(itself),
  });

  const watching = ViewPlugin.define((view) => {
    hooks.opened(view);
    return {
      update: (update: ViewUpdate): void => {
        if (update.docChanged) hooks.edited(update.view);
      },
      destroy: (): void => hooks.closed(view),
    };
  });

  const pressing = EditorView.domEventHandlers({
    click: (event, view): false => {
      const pressed =
        event.target instanceof Element
          ? event.target.closest(`[${THREAD}]`)
          : null;
      const id = pressed?.getAttribute(THREAD);
      // Pressing a passage shows its thread; dragging over it selects words.
      if (id && view.state.selection.main.empty) hooks.press(id, view);
      return false;
    },
  });

  return {
    extension: [field, watching, pressing],
    mark: (next) => set.of(next),
    marksOf: (state): (CommentMark & { active: boolean })[] => {
      const found: (CommentMark & { active: boolean })[] = [];
      state.field(field).between(0, state.doc.length, (from, to, mark) => {
        const id: unknown = mark.spec.attributes?.[THREAD];
        if (typeof id === "string") {
          found.push({
            id,
            from,
            to,
            active: String(mark.spec.class).includes(LOOKED_AT),
          });
        }
      });
      return found;
    },
  };
}
