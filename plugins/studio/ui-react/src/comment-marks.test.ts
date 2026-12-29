import { expect, test } from "bun:test";
import { createBodyEditorState } from "./body-editor";
import { commentMarksOf, markComments } from "./comment-marks";

const TEXT = "Doors open at six.\n\nThe lanterns go out at eleven.";
const MARK = { id: "a", from: 20, to: 49 };

function marked(): ReturnType<typeof createBodyEditorState> {
  return createBodyEditorState(TEXT).update({
    effects: markComments({ marks: [MARK], active: null }),
  }).state;
}

test("a commented passage is marked in the writing", () => {
  expect(commentMarksOf(createBodyEditorState(TEXT))).toEqual([]);
  expect(commentMarksOf(marked())).toEqual([MARK]);
});

test("a mark moves with what is typed before it, until it is found again", () => {
  const typed = marked().update({
    changes: { from: 0, insert: "Tonight: " },
  }).state;
  expect(commentMarksOf(typed)).toEqual([{ id: "a", from: 29, to: 58 }]);
  expect(typed.doc.sliceString(29, 58)).toBe("The lanterns go out at eleven");
});

test("a place that is not in the text is not marked", () => {
  const state = createBodyEditorState("Short.").update({
    effects: markComments({
      marks: [MARK, { id: "b", from: 3, to: 3 }, { id: "c", from: 0, to: 5 }],
      active: "c",
    }),
  }).state;
  expect(commentMarksOf(state)).toEqual([{ id: "c", from: 0, to: 5 }]);
});
