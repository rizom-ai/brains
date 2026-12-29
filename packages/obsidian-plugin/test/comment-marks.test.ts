import { describe, expect, it } from "bun:test";
import { EditorState } from "@codemirror/state";
import {
  commentMarking,
  type CommentMark,
} from "../src/obsidian/comment-marks";

const TEXT = "Doors open at six.\n\nThe lanterns go out at eleven.";
const MARK: CommentMark = { id: "a", from: 20, to: 49 };

function editor(text: string = TEXT): {
  marking: ReturnType<typeof commentMarking>;
  state: EditorState;
} {
  const marking = commentMarking({
    press: () => undefined,
    opened: () => undefined,
    closed: () => undefined,
    edited: () => undefined,
  });
  return {
    marking,
    state: EditorState.create({ doc: text, extensions: marking.extension }),
  };
}

/**
 * The passages people commented on, marked in the note's editor: found by
 * their words outside it, and moved with what is typed until found again.
 */
describe("the marks of commented passages in the editor", () => {
  it("are on the passages they are told", () => {
    const { marking, state } = editor();

    expect(marking.marksOf(state)).toEqual([]);

    const marked = state.update({
      effects: marking.mark({ marks: [MARK], active: undefined }),
    }).state;

    expect(marking.marksOf(marked)).toEqual([{ ...MARK, active: false }]);
  });

  it("tell the thread being looked at from the others", () => {
    const { marking, state } = editor();
    const marked = state.update({
      effects: marking.mark({
        marks: [{ id: "b", from: 0, to: 5 }, MARK],
        active: "a",
      }),
    }).state;

    expect(marking.marksOf(marked)).toEqual([
      { id: "b", from: 0, to: 5, active: false },
      { ...MARK, active: true },
    ]);
  });

  it("move with what is typed before them, until they are found again", () => {
    const { marking, state } = editor();
    const typed = state
      .update({ effects: marking.mark({ marks: [MARK], active: undefined }) })
      .state.update({ changes: { from: 0, insert: "Tonight: " } }).state;

    expect(marking.marksOf(typed)).toEqual([
      { id: "a", from: 29, to: 58, active: false },
    ]);
    expect(typed.doc.sliceString(29, 58)).toBe("The lanterns go out at eleven");
  });

  it("leave out a place that is not in the text", () => {
    const { marking, state } = editor("Short.");
    const marked = state.update({
      effects: marking.mark({
        marks: [MARK, { id: "b", from: 3, to: 3 }, { id: "c", from: 0, to: 5 }],
        active: undefined,
      }),
    }).state;

    expect(marking.marksOf(marked)).toEqual([
      { id: "c", from: 0, to: 5, active: false },
    ]);
  });

  it("go when there are none to show", () => {
    const { marking, state } = editor();
    const cleared = state
      .update({ effects: marking.mark({ marks: [MARK], active: undefined }) })
      .state.update({
        effects: marking.mark({ marks: [], active: undefined }),
      }).state;

    expect(marking.marksOf(cleared)).toEqual([]);
  });
});
