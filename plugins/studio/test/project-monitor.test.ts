import { it, expect } from "bun:test";
import {
  evaluateProject,
  advanceSchedule,
  type Fact,
  type Finding,
} from "../src/project-monitor";
it("reads member IDs, not lookalike display names", () => {
  const rows = (member: unknown): Fact[] => [
    fact("c", "blocked", { commitment: true, assignedTo: [member] }),
  ];
  const promise: Finding = { id: "c", reason: "follow" };
  expect(
    evaluateProject(rows({ id: "user:ada", name: "Ada" }), "ada", now, []),
  ).toContainEqual(promise);
  expect(
    evaluateProject(rows({ name: "user:ada" }), "ada", now, []),
  ).not.toContainEqual(promise);
});
const now = Date.parse("2026-12-14T09:00Z");
const fact = (
  id: string,
  status: string,
  extra: Record<string, unknown> = {},
): Fact => ({
  id,
  entityType: "action-item",
  updated: "2026-12-13",
  frontmatter: { status, ...extra },
});
const task = fact("b", "doing", {
  commitment: true,
  assignedTo: ["user:ada"],
  dependsOn: ["a"],
  dueDate: "2026-12-15",
});
it("only treats an explicit completed dependency as a release, never an absent one", () => {
  const first = evaluateProject([task, fact("a", "open")], "ada", now, []);
  expect(first).toContainEqual({ id: "b", reason: "waiting" });
  expect(evaluateProject([task], "ada", now, first)).not.toContainEqual({
    id: "b",
    reason: "released",
  });
  const second = evaluateProject([task, fact("a", "done")], "ada", now, first);
  expect(second).toContainEqual({ id: "b", reason: "released" });
  expect(second).not.toContainEqual({ id: "b", reason: "waiting" });
  expect(
    evaluateProject([task, fact("a", "done")], "ada", now, second),
  ).not.toContainEqual({ id: "b", reason: "released" });
});
it("retires reminders only on visible closure, and never assigns another person’s promise to me", () => {
  const first = evaluateProject([task], "ada", now, []);
  expect(first).toContainEqual({ id: "b", reason: "follow" });
  expect(evaluateProject([task], "bob", now, [])).not.toContainEqual({
    id: "b",
    reason: "follow",
  });
  expect(evaluateProject([], "ada", now, first)).toEqual([]);
  expect(
    evaluateProject([fact("b", "done")], "ada", now, first),
  ).toContainEqual({ id: "b", reason: "resolved" });
});
it("skips missed editions while preserving the selected time", () => {
  expect(advanceSchedule(now, now + 86400000 * 3, 1)).toEqual({
    next: now + 86400000 * 4,
    publish: true,
  });
  expect(advanceSchedule(now, now + 3600000, 7)).toEqual({
    next: now + 86400000 * 7,
    publish: false,
  });
});
