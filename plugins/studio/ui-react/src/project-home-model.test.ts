import { expect, it } from "bun:test";
import {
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
  expect(counts.todo.map((c) => c.id)).toEqual(["owned"]);
  expect(counts.doing.map((c) => c.id)).toEqual(["doing", "blocked"]);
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
