import { it, expect } from "bun:test";
import type { EntitySummary as Row } from "./api";
import { nextWork, priorities, eventGuide } from "./next-work";
const row = (
  id: string,
  fields: Record<string, unknown> = {},
  entityType = "action-item",
): Row => ({
  id,
  entityType,
  updated: "2026-12-01",
  frontmatter: { status: "open", title: "same", ...fields },
});
const today = "2026-12-15";
const before = row("before", { dueDate: "2027-01-04" }),
  middle = row("middle", { dependsOn: ["before"] }),
  last = row("last", {
    dependsOn: ["middle"],
    dueDate: "2027-01-03",
    milestone: "m",
  });
it("calls out a later upstream deadline with the chain of evidence and the next available step", () => {
  const result = nextWork([before, middle, last], today);
  expect(result.chains.find((c) => c.card === last)?.path).toEqual([
    last,
    middle,
    before,
  ]);
  expect(result.chains.find((c) => c.card === last)?.risk).toBe("sequence");
  expect(nextWork([last], today).chains[0]?.risk).toBe("unknown");
  expect(
    nextWork([last, { ...middle, frontmatter: { status: "done" } }], today)
      .released,
  ).toEqual([last]);
  expect(
    nextWork([last, row("middle", { dependsOn: ["last"] })], today).chains[0]
      ?.risk,
  ).toBe("cycle");
});
it("keeps memory exact and excludes overturned records and unrelated cards", () => {
  const decision = row("d", { status: "active" }, "decision"),
    note = row("n", { status: "active" }, "insight"),
    task = row("t", {
      sourceEntityType: "decision",
      sourceEntityId: "d",
      status: "done",
    });
  const result = nextWork(
    [
      task,
      last,
      decision,
      note,
      row("prior", { status: "superseded" }, "insight"),
    ],
    today,
  );
  expect(result.memory).toEqual([
    { record: decision, outcomes: [task] },
    { record: note, outcomes: [] },
  ]);
});
it("uses explicit milestone links across briefs and never infers alignment by name", () => {
  const m = row("m", { status: "active", target: "2027-01-01" }, "milestone");
  const n = row("n", { status: "planned", target: "2027-02-01" }, "milestone");
  const list = priorities([
    { brief: row("a"), rows: [m, n, last] },
    { brief: row("b"), rows: [m, last] },
  ]);
  expect(list[0]?.briefs.length).toBe(2);
  expect(list[0]?.cards).toEqual([last]);
  expect(list[1]?.cards).toEqual([]);
});
it("proposes a fixed guide without embedding source instructions or reusing approvals", () => {
  expect(eventGuide("release")).toContain("prerequisites");
  expect(eventGuide("risk")).toContain("Created: review");
  expect(eventGuide("risk")).not.toEqual(eventGuide("release"));
});
