import { expect, it } from "bun:test";
import {
  carrierView,
  overturned,
  projectNextStep,
  projectProgress,
  readProjectMembers,
  readBriefs,
} from "./project-home-model";
import type { EntitySummary } from "./api";

function row(
  id: string,
  entityType: string,
  frontmatter: Record<string, unknown>,
): EntitySummary {
  return { id, entityType, frontmatter, updated: "2026-11-01T00:00:00Z" };
}

it("marks superseded decisions and insights as overturned but not active ones", () => {
  expect(overturned(row("d", "decision", { status: "superseded" }))).toBe(true);
  expect(overturned(row("i", "insight", { status: "superseded" }))).toBe(true);
  expect(overturned(row("new", "decision", { status: "active" }))).toBe(false);
  expect(overturned(row("other", "note", { status: "superseded" }))).toBe(
    false,
  );
});

it("shows the project's own next step, whatever its opportunities say", () => {
  const brief = row("p", "project", { nextStep: " Review the brief " });
  const fund = row("fund", "opportunity", {
    status: "in",
    deadline: "2027-01-01",
    nextStep: "Draft budget",
  });
  expect(projectNextStep(brief, [fund])).toEqual({ step: "Review the brief" });
  expect(projectNextStep(brief, [])).toEqual({ step: "Review the brief" });
});

it("borrows a missing next step from the nearest in-play opportunity and names it, not from a watched, submitted or unrelated record", () => {
  const brief = row("p", "project", { nextStep: " " });
  const due = { deadline: "2027-01-01", nextStep: "Ignore" };
  const inactive = [
    row("watch", "opportunity", { ...due, status: "watch" }),
    row("sent", "opportunity", { ...due, status: "submitted" }),
    row("note", "note", { ...due, status: "in" }),
  ];
  expect(projectNextStep(brief, inactive)).toBeUndefined();
  const members = [
    ...inactive,
    row("later", "opportunity", {
      status: "in",
      deadline: "2027-03-10",
      nextStep: "Submit",
    }),
    row("undated", "opportunity", { status: "in", nextStep: "Check date" }),
    row("first", "opportunity", {
      status: "drafting",
      deadline: "2027-02-01",
      nextStep: "Draft budget",
    }),
  ];
  for (const rows of [members, [...members].reverse()]) {
    const next = projectNextStep(brief, rows);
    expect(next?.step).toBe("Draft budget");
    expect(next?.from?.id).toBe("first");
  }
  expect(
    projectNextStep(brief, [row("empty", "opportunity", { status: "in" })]),
  ).toBeUndefined();
});

it("offers no card to take that names someone without an account", () => {
  const progress = projectProgress([
    row("named", "action-item", {
      status: "open",
      assignedTo: [{ name: "Jan" }],
    }),
    row("free", "action-item", { status: "open", assignedTo: [] }),
  ]);
  expect(progress.take.map(({ id }) => id)).toEqual(["free"]);
  expect(progress.todo.map(({ id }) => id)).toEqual(["named", "free"]);
});

it("counts admitted cards beyond a page once and uses the exact saved value, never the title", async () => {
  const cards = Array.from({ length: 205 }, (_, index) =>
    row(String(index), "action-item", { status: "open" }),
  );
  cards.push(
    row("owned", "action-item", { status: "open", assignedTo: ["user:alice"] }),
    row("done", "action-item", { status: "done" }),
    row("doing", "action-item", { status: "doing" }),
    row("blocked", "action-item", { status: "blocked" }),
    row("dropped", "action-item", { status: "dropped" }),
    row("note", "note", {}),
  );
  const calls: number[] = [];
  const signal = new AbortController().signal;
  const brief = row("p", "project", {
    title: "Harbor",
    value: "H + 1",
    grouping: "initiatives",
  });
  const members = await readProjectMembers(
    {
      fetchGrouping: async (grouping, query, scope) => {
        expect(scope).toBe(signal);
        expect(grouping).toBe("initiatives");
        expect(query.value).toBe("H + 1");
        calls.push(query.offset);
        return {
          kind: "members",
          total: cards.length,
          entities: cards.slice(query.offset, query.offset + query.limit),
        };
      },
    },
    brief,
    signal,
  );
  expect(calls).toEqual([0, 100, 200]);
  const counts = projectProgress(members);
  expect(counts.take).toHaveLength(205);
  expect(counts.todo).toHaveLength(206);
  expect(counts.todo.at(-1)?.id).toBe("owned");
  expect(counts.doing.map((c) => c.id)).toEqual(["doing"]);
  expect(counts.blocked.map((c) => c.id)).toEqual(["blocked"]);
  expect(counts.done).toHaveLength(1);
});

it("keeps the access-scoped list and excludes archived and disconnected briefs", async () => {
  const rows = [
    row("visible", "project", {
      grouping: "projects",
      value: "Harbor",
      phase: "active",
    }),
    row("old", "project", {
      grouping: "projects",
      value: "Fair",
      phase: "archived",
    }),
    row("unbound", "project", { grouping: "other", value: "Harbor" }),
  ];
  const results = await readBriefs(
    {
      fetchEntities: async (type, query) => {
        expect(type).toBe("project");
        expect(query?.scope).toBe("collection");
        const offset = query?.offset ?? 0;
        return { total: rows.length, entities: rows.slice(offset, offset + 1) };
      },
    },
    "projects",
    new AbortController().signal,
  );
  expect(results.map((p) => p.id)).toEqual(["visible"]);
});

it("rejects a member page with more records than its access-scoped total", async () => {
  await expect(
    readProjectMembers(
      {
        fetchGrouping: async () => ({
          kind: "members",
          total: 0,
          entities: [row("card", "action-item", { status: "open" })],
        }),
      },
      row("p", "project", { grouping: "projects", value: "A" }),
      new AbortController().signal,
    ),
  ).rejects.toThrow(/changed/);
});

it("refuses to display partial progress if a member page disappears", async () => {
  await expect(
    readProjectMembers(
      {
        fetchGrouping: async () => ({
          kind: "members",
          total: 2,
          entities: [],
        }),
      },
      row("p", "project", { grouping: "projects", value: "A" }),
      new AbortController().signal,
    ),
  ).rejects.toThrow(/changed/);
});

it("offers each person only the carrier steps that are theirs", () => {
  const member = { member: "user:a", admin: false, canAct: true };
  const admin = { member: "user:z", admin: true, canAct: true };
  const brief = (fields: Record<string, unknown>): EntitySummary =>
    row("p", "project", fields);
  const free = brief({});
  expect(carrierView(free, member)).toEqual({ state: "free", steps: ["ask"] });
  expect(carrierView(free, admin)).toEqual({
    state: "free",
    steps: ["assign"],
  });
  expect(carrierView(free, { ...member, canAct: false })).toEqual({
    state: "free",
    steps: [],
  });
  expect(carrierView(free, { admin: false, canAct: true })).toEqual({
    state: "free",
    steps: [],
  });

  const asked = brief({ carrierRequest: ["user:a"] });
  expect(carrierView(asked, member)).toEqual({
    state: "asked",
    by: "user:a",
    steps: ["withdraw"],
  });
  expect(carrierView(asked, { ...member, member: "user:b" })).toEqual({
    state: "asked",
    by: "user:a",
    steps: [],
  });
  expect(carrierView(asked, admin)).toEqual({
    state: "asked",
    by: "user:a",
    steps: ["approve", "decline"],
  });

  // A request on a project someone carries is no longer one.
  const carried = brief({ carrier: ["user:a"], carrierRequest: ["user:b"] });
  expect(carrierView(carried, member)).toEqual({
    state: "carried",
    by: "user:a",
    steps: ["release"],
  });
  expect(carrierView(carried, { ...member, member: "user:b" })).toEqual({
    state: "carried",
    by: "user:a",
    steps: [],
  });
  expect(carrierView(carried, admin)).toEqual({
    state: "carried",
    by: "user:a",
    steps: ["release", "assign"],
  });
});
