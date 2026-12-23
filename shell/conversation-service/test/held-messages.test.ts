import { describe, expect, it } from "bun:test";
import { heldMessageIds } from "../src/held-messages";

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

  it("shows a question that has no answer yet", () => {
    expect(heldMessageIds([user("q")]).size).toBe(0);
  });
});
