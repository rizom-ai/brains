import { expect, test } from "bun:test";
import type { CommentThread } from "@brains/contracts";
import {
  canRemoveThread,
  commentMarks,
  passageLine,
  placeComments,
  selectedPassage,
  withThread,
} from "./comment-model";

const TEXT =
  "Doors open at six.\n\nThe lanterns go out at eleven, before the last ferry.\n\nVolunteers meet at the boathouse.";

function thread(
  id: string,
  quote: string,
  more: Partial<CommentThread> = {},
): CommentThread {
  return {
    id,
    entityType: "note",
    entityId: "lantern-night",
    passage: { quote, before: "", after: "" },
    created: `2026-12-24T14:0${id.length}:00.000Z`,
    remarks: [
      {
        by: "noor",
        name: "Noor Reed",
        at: "2026-12-24T14:02:00.000Z",
        text: "?",
      },
    ],
    ...more,
  };
}

test("open threads come in the order of their passages, the lost ones last", () => {
  const placed = placeComments(TEXT, [
    thread("c", "Volunteers meet"),
    thread("gone", "A sentence that was cut from this note entirely"),
    thread("a", "Doors open"),
    thread("done", "at eleven", {
      resolved: {
        by: "tomas",
        name: "Tomas Lund",
        at: "2026-12-24T15:00:00.000Z",
      },
    }),
  ]);
  expect(placed.open.map(({ thread: one }) => one.id)).toEqual([
    "a",
    "c",
    "gone",
  ]);
  expect(placed.open.at(-1)?.range).toBeUndefined();
  expect(placed.resolved.map(({ id }) => id)).toEqual(["done"]);
});

test("the page marks only open threads whose passage is still there", () => {
  expect(
    commentMarks(TEXT, [
      thread("a", "The lanterns go out at eleven"),
      thread("gone", "A sentence that was cut from this note entirely"),
    ]),
  ).toEqual([{ id: "a", from: 20, to: 49 }]);
});

test("the words a comment is being written on are marked too", () => {
  expect(
    commentMarks(TEXT, [], {
      quote: "Volunteers meet",
      before: "",
      after: "",
    }),
  ).toEqual([{ id: "", from: 75, to: 90 }]);
});

test("selected words become a passage with what stands around them", () => {
  const from = TEXT.indexOf("eleven");
  expect(selectedPassage(TEXT, { from, to: from + 6 })).toEqual({
    quote: "eleven",
    before: expect.stringContaining("go out at "),
    after: expect.stringContaining(", before the last ferry."),
  });
  expect(selectedPassage(TEXT, null)).toBeUndefined();
  expect(selectedPassage(TEXT, { from: 18, to: 20 })).toBeUndefined();
});

test("a passage is one line in a thread's head", () => {
  expect(
    passageLine({ quote: "one\n\ntwo  three", before: "", after: "" }),
  ).toBe("one two three");
  expect(
    passageLine({ quote: "x".repeat(200), before: "", after: "" }),
  ).toHaveLength(140);
});

test("who opened a thread, and an admin, may take it away", () => {
  const one = thread("a", "Doors open");
  expect(canRemoveThread(one, { me: "noor", admin: false })).toBe(true);
  expect(canRemoveThread(one, { me: "tomas", admin: false })).toBe(false);
  expect(canRemoveThread(one, { me: "tomas", admin: true })).toBe(true);
});

test("an answer replaces its thread, a new thread joins, a removed one goes", () => {
  const a = thread("a", "Doors open");
  const b = thread("b", "Volunteers meet");
  const answered = { ...a, remarks: [...a.remarks, ...a.remarks] };
  expect(
    withThread([a, b], { act: "answer", threadId: "a", text: "!" }, answered),
  ).toEqual([answered, b]);
  expect(
    withThread(
      [a],
      {
        act: "open",
        entityType: "note",
        entityId: "x",
        passage: b.passage,
        text: "!",
      },
      b,
    ),
  ).toEqual([a, b]);
  expect(
    withThread([a, b], { act: "remove", threadId: "a" }, undefined),
  ).toEqual([b]);
});
