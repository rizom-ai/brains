import { expect, test } from "bun:test";
import {
  placeComments,
  withThread,
  withoutProposal,
} from "../src/comment-threads";

test("ties use creation time and missing passages keep their input order", () => {
  const missing = { quote: "sun", before: "", after: "" };
  const found = { quote: "moon", before: "", after: "" };
  const threads = [
    { id: "missing-b", passage: missing, created: "2026-05-02" },
    { id: "new", passage: found, created: "2026-05-02" },
    { id: "missing-a", passage: missing, created: "2026-05-01" },
    { id: "old", passage: found, created: "2026-05-01" },
  ];
  const placed = placeComments("moon", threads);

  expect(placed.open.map(({ thread }) => thread.id)).toEqual([
    "old",
    "new",
    "missing-b",
    "missing-a",
  ]);
  expect(threads[0]?.id).toBe("missing-b");
});

test("accepting a proposal replaces its suggestion with the returned thread", () => {
  const proposals = [{ id: "one" }, { id: "two" }];
  const action = { act: "accept", threadId: "one" };
  const accepted = { id: "saved" };
  expect(withoutProposal(proposals, action)).toEqual([{ id: "two" }]);
  expect(withThread([], action, accepted)).toEqual([accepted]);
  expect(proposals).toHaveLength(2);
});
