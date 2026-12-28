import { expect, it } from "bun:test";
import {
  boardPresentation,
  calendarPresentation,
  timelineEntries,
  mapEntries,
  selectionPage,
} from "./library-presentations";
const states = [
  { id: "open", label: "To do" },
  { id: "blocked", label: "Blocked" },
];
const rows = [
  { id: "a", status: "blocked", title: "Listen", date: "2026-10-06" },
  { id: "b", status: "open", title: "Listen", date: "2026-11-01" },
  { id: "c", status: "open", title: "Think" },
];
it("keeps lifecycle order, identities and labels, not task ownership or display titles", () => {
  const { cells } = boardPresentation("task", states, rows, {});
  expect(cells.map((c) => c.items.map((i) => i.id))).toEqual([
    ["b", "c"],
    ["a"],
  ]);
  expect(cells[1]?.items[0]?.link).toEqual({
    kind: "entity",
    entityType: "task",
    id: "a",
  });
});
it("reads large columns independently, never inferring totals from a mixed page", async () => {
  const page = await selectionPage(
    "board",
    states,
    "",
    { open: 500 },
    async (status, offset) => ({
      total: status === "blocked" ? 1 : status === "open" ? 501 : 502,
      offset,
      next: status ? null : 100,
      rows: status ? [{ id: status, title: status, status }] : [],
    }),
  );
  expect(page.totals).toEqual({ open: 501, blocked: 1 });
  expect(page.rows.map((r) => r.id)).toEqual(["open", "blocked"]);
  await expect(
    selectionPage("board", states, "", {}, async () => ({
      total: 501,
      offset: 0,
      next: 100,
      rows: [],
    })),
  ).rejects.toThrow("changed");
});
it("orders supplied dates and retains missing dates without manufacturing midnight events", () => {
  const result = timelineEntries([...rows].reverse());
  expect(result.dated.map((r) => r.id)).toEqual(["a", "b"]);
  expect(result.undated.map((r) => r.id)).toEqual(["c"]);
});
it("keeps named places without coordinates off the map and accepts zero coordinates", () => {
  const result = mapEntries(
    rows.map((r, i) => ({
      ...r,
      ...(i === 0
        ? { place: "Pier", latitude: 0, longitude: 0 }
        : i === 1
          ? { place: "River" }
          : {}),
    })),
  );
  expect(result.located.map((r) => r.id)).toEqual(["a"]);
  expect(result.unlocated.map((r) => r.id)).toEqual(["b", "c"]);
});
it("pages long columns independently", () => {
  const many = Array.from({ length: 120 }, (_, n) => ({
    id: String(n),
    title: "Note",
    status: "open",
  }));
  const { cells } = boardPresentation(
    "task",
    states,
    [...many.slice(100), ...rows],
    {
      open: 122,
    },
  );
  const phone = boardPresentation(
    "task",
    states,
    [...many.slice(100), ...rows],
    { open: 122 },
    true,
  );
  expect(phone.columns).toBe(1);
  expect(phone.cells[0]?.label).toBe("To do · 122");
  expect(cells[0]?.items).toHaveLength(22);
  expect(cells[1]?.items[0]?.id).toBe("a");
});
it("keeps missing dates and dates outside the month separate and reachable", () => {
  const view = calendarPresentation("call", "Deadline", rows, "2026-10");
  expect(view.grid.items.map((i) => i.id)).toEqual(["a"]);
  expect(view.months).toEqual(["2026-10", "2026-11"]);
  expect(view.undated.map((r) => r.id)).toEqual(["c"]);
  expect(
    calendarPresentation("call", "Deadline", rows, "2026-11").grid.items[0]?.id,
  ).toBe("b");
});
