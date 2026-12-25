import { it, expect } from "bun:test";
import { coordination } from "./project-coordination";
import type { EntitySummary } from "./api";
function card(
  id: string,
  status: string,
  assignedTo: string[],
  dueDate = "",
): EntitySummary {
  return {
    id,
    entityType: "action-item",
    updated: "2026-12-24T12:00:00Z",
    frontmatter: { status, assignedTo, dueDate },
  };
}
it("counts shared work once per person, not as capacity, and separates closed work from risk", () => {
  const result = coordination(
    [
      card("a", "blocked", ["user:a", "user:b", "user:a"], "2026-12-24"),
      card("b", "doing", [], "2026-12-25"),
      card("c", "open", ["user:a"], "2027-01-02"),
      card("d", "dropped", ["user:b"]),
      card("e", "done", ["user:b"], "2026-12-20"),
    ],
    "2026-12-25",
  );
  expect([...result.load]).toEqual([
    ["user:a", 2],
    ["user:b", 1],
  ]);
  expect(result.unclaimed).toBe(1);
  expect(result.risks.map((r) => [r.card.id, r.reasons])).toEqual([
    ["a", ["Blocked", "Overdue"]],
    ["b", ["Due within 7 days", "Unclaimed"]],
  ]);
});
it("links only explicit decision sources and excludes superseded decisions and dropped work", () => {
  const decision = { ...card("d", "active", []), entityType: "decision" };
  const follow = {
    ...card("a", "done", []),
    frontmatter: {
      status: "done",
      sourceEntityType: "decision",
      sourceEntityId: "d",
    },
  };
  const report = coordination(
    [
      decision,
      { ...decision, id: "x" },
      { ...decision, id: "old", frontmatter: { status: "superseded" } },
      follow,
      {
        ...follow,
        id: "wrong",
        frontmatter: { ...follow.frontmatter, sourceEntityType: "note" },
      },
      {
        ...follow,
        id: "gone",
        frontmatter: { ...follow.frontmatter, status: "dropped" },
      },
    ],
    "2026-12-25",
  );
  expect(
    report.decisions.map((d) => [d.decision.id, d.cards.map((c) => c.id)]),
  ).toEqual([
    ["d", ["a"]],
    ["x", []],
  ]);
});
