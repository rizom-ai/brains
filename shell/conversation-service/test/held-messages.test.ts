import { describe, expect, it } from "bun:test";
import {
  FROM_SHARED_COPY_METADATA_KEY,
  groupHeldMessageIds,
  heldMessageIds,
  sharedContentBrains,
} from "../src/held-messages";

const user = (
  id: string,
): { id: string; role: string; metadata: Record<string, unknown> } => ({
  id,
  role: "user",
  metadata: { userPermissionLevel: "admin" },
});
const answer = (
  id: string,
  metadata: Record<string, unknown>,
): { id: string; role: string; metadata: Record<string, unknown> } => ({
  id,
  role: "assistant",
  metadata,
});

describe("sharedContentBrains", () => {
  it("names the brains, and one nobody knows on an answer marked before names were kept", () => {
    const marked = (mark: unknown): string[] =>
      sharedContentBrains(
        answer("a", { [FROM_SHARED_COPY_METADATA_KEY]: mark }),
      );
    expect(marked(["third.example"])).toEqual(["third.example"]);
    expect(marked(true)).toEqual(["another brain"]);
    expect(marked(undefined)).toEqual([]);
  });
});

describe("heldMessageIds", () => {
  it("keeps an answer from restricted content, and its question, with the owner", () => {
    expect([
      ...heldMessageIds([
        user("q1"),
        answer("a1", { userPermissionLevel: "admin", answerLevel: "trusted" }),
        user("q2"),
        answer("a2", { userPermissionLevel: "admin", answerLevel: "admin" }),
        user("q3"),
        answer("a3", { userPermissionLevel: "trusted" }),
      ]),
    ]).toEqual(["a2", "q2"]);
  });

  it("holds an answer nothing is known about", () => {
    expect([...heldMessageIds([user("q"), answer("a", {})])]).toEqual([
      "a",
      "q",
    ]);
    expect(
      heldMessageIds([user("q"), answer("a", { userPermissionLevel: "admin" })])
        .size,
    ).toBe(2);
  });

  it("holds the question when any answer to it is held", () => {
    expect([
      ...heldMessageIds([
        user("q"),
        answer("a1", { userPermissionLevel: "admin" }),
        answer("a2", { userPermissionLevel: "trusted" }),
      ]),
    ]).toEqual(["a1", "q"]);
  });

  it("holds an answer made from a group's own records, whatever its level", () => {
    expect([
      ...heldMessageIds([
        user("q"),
        answer("a", {
          userPermissionLevel: "trusted",
          answerLevel: "trusted",
          groupRecordsOf: ["grp_board"],
        }),
      ]),
    ]).toEqual(["a", "q"]);
  });

  it("shows a question that has no answer yet", () => {
    expect(heldMessageIds([user("q")]).size).toBe(0);
  });
});

describe("groupHeldMessageIds", () => {
  const history = [
    user("q1"),
    answer("a1", { userPermissionLevel: "trusted" }),
    user("q2"),
    answer("a2", { groupRecordsOf: ["grp_board", "grp_staff"] }),
  ];

  it("holds such an answer from whoever is not in every one of its groups", () => {
    expect(groupHeldMessageIds(history, ["grp_board", "grp_staff"]).size).toBe(
      0,
    );
    for (const groups of [["grp_board"], ["grp_staff"], []])
      expect([...groupHeldMessageIds(history, groups)]).toEqual(["a2", "q2"]);
  });

  it("holds an answer whose groups cannot be read", () => {
    for (const groupRecordsOf of ["grp_board, grp_staff", null, { id: 1 }])
      expect(
        groupHeldMessageIds([answer("a", { groupRecordsOf })], ["grp_board"])
          .size,
      ).toBe(1);
  });
});
