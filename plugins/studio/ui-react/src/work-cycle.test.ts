import { expect, it } from "bun:test";
import type { EntitySummary } from "./api";
import { workCycle, acrossProjects } from "./work-cycle";
const row = (
  id: string,
  frontmatter: Record<string, unknown>,
  entityType = "action-item",
): EntitySummary => ({
  id,
  entityType,
  frontmatter,
  updated: "2026-01-01T12:00:00Z",
});
const active = { status: "open", assignedTo: ["user:ada"], commitment: true };
it("never treats missing dependencies as complete, respects owners, and retires completed follow-ups", () => {
  const rows = [
    row("a", { ...active, dependsOn: ["b", "invisible"], milestone: "m" }),
    row("b", { ...active, status: "done" }),
    row("c", { ...active, assignedTo: ["user:bob"] }),
    row("m", { target: "2026-02-01", status: "planned" }, "milestone"),
  ];
  const cycle = workCycle(rows, "ada", "2026-01-20");
  expect(cycle.follow.map((r) => r.id)).toEqual(["a"]);
  expect(cycle.timeline[0]?.cards.map((r) => r.id)).toEqual(["a"]);
  expect(cycle.waiting.get("a")).toEqual([undefined]);
  expect(cycle.ready.map((r) => r.id)).toEqual(["c"]);
});
it("knows an owner recorded with their name", () => {
  const card = row("a", {
    ...active,
    status: "blocked",
    assignedTo: [{ id: "user:ada", name: "Ada" }],
  });
  expect(workCycle([card], "ada", "2026-01-02").follow).toEqual([card]);
  const owners = acrossProjects([
    { brief: row("p", {}, "project"), rows: [card] },
  ]).owners;
  expect([...owners.keys()]).toEqual(["user:ada"]);
});
it("counts exact shared cards only once and flags distinct open work across projects", () => {
  const shared = row("a", active);
  const result = acrossProjects([
    { brief: row("p", {}, "project"), rows: [shared] },
    { brief: row("q", {}, "project"), rows: [shared, row("b", active)] },
  ]);
  expect(result.shared.map((x) => x.card.id)).toEqual(["a"]);
  expect(result.owners.get("user:ada")?.size).toBe(2);
  expect(result.open).toBe(2);
});
