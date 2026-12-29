import { EditorSelection, EditorState } from "@codemirror/state";
import { expect, test } from "bun:test";
import { bodyChanges } from "./body-editor";

const doc = "First paragraph.\n\nReview after lunch.";

test("typing stays at the caret after a teammate appends text", () => {
  const state = EditorState.create({ doc, selection: { anchor: 6 } });
  const updated = state.update({
    changes: bodyChanges(doc, `${doc} Later.`),
  }).state;
  expect(
    updated.update(updated.replaceSelection("more ")).state.doc.toString(),
  ).toBe("First more paragraph.\n\nReview after lunch. Later.");
});

test("a backwards selection follows an unchanged passage between two edits", () => {
  const state = EditorState.create({
    doc,
    selection: EditorSelection.range(15, 6),
  });
  const next = "📌 New paragraph.\n\nReview tomorrow.";
  const updated = state.update({ changes: bodyChanges(doc, next) }).state;
  expect(updated.doc.toString()).toBe(next);
  const { anchor, head } = updated.selection.main;
  expect(updated.sliceDoc(head, anchor)).toBe("paragraph");
});

test("a large rewrite still preserves the unchanged suffix", () => {
  const next = "x".repeat(5000) + " after lunch.";
  const state = EditorState.create({
    doc,
    selection: { anchor: doc.length - 1 },
  });
  const updated = state.update({ changes: bodyChanges(doc, next) }).state;
  expect(updated.doc.toString()).toBe(next);
  expect(updated.selection.main.head).toBe(next.length - 1);
});
