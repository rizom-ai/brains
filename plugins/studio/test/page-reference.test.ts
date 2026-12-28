import { it, expect } from "bun:test";
import {
  PageOrders,
  movedSince,
  pageVersion,
  pageOrder,
} from "../src/page-reference";
it("binds the visible order, actor, page and query, not query insertion order", () => {
  const page = (...ids: string[]): unknown => ({
    view: { blocks: [{ type: "list", items: ids.map((id) => ({ id })) }] },
  });
  const stamp = pageVersion(
    "me",
    "shows",
    { q: "h", view: "list" },
    page("b", "a"),
  );
  expect(
    pageVersion("me", "shows", { view: "list", q: "h" }, page("b", "a")),
  ).toBe(stamp);
  expect(
    pageVersion("me", "shows", { view: "list", q: "h" }, page("a", "b")),
  ).not.toBe(stamp);
  expect(pageVersion("me", "shows", { view: "list" }, page("b", "a"))).not.toBe(
    stamp,
  );
  expect(
    pageVersion("me", "other", { q: "h", view: "list" }, page("b", "a")),
  ).not.toBe(stamp);
  expect(
    pageVersion("you", "shows", { q: "h", view: "list" }, page("b", "a")),
  ).not.toBe(stamp);
});
it("uses the calendar days in display order, keeps columns separate and never follows links or actions", () => {
  const items = [
    { id: "late", day: "2027-03-20" },
    { id: "due", day: "2027-03-01" },
    { id: "meeting", title: "Meeting", day: "2027-03-01" },
  ];
  expect(
    pageOrder({
      view: {
        blocks: [
          {
            type: "detail",
            master: {
              type: "columns",
              primary: [{ type: "month", items }],
              aside: [
                {
                  type: "matrix",
                  cells: [{ items: [{ id: "a" }] }, { items: [{ id: "b" }] }],
                },
              ],
            },
            blocks: [{ type: "list", items: [{ id: "detail" }] }],
          },
          { type: "actions", items: [{ id: "ignore" }] },
        ],
      },
    }),
  ).toEqual([
    [{ id: "due" }, { id: "meeting", title: "Meeting" }],
    [{ id: "late" }],
    [{ id: "a" }],
    [{ id: "b" }],
  ]);
});
it("keeps the order someone had on screen, of the latest pages only", () => {
  const page = (id: string): unknown => ({
    view: { blocks: [{ type: "list", items: [{ id }] }] },
  });
  const orders = new PageOrders(2);
  orders.keep("a", page("first"));
  orders.keep("b", page("second"));
  expect(orders.seen("a")).toEqual([[{ id: "first" }]]);
  // Shown once more, so the other is now the oldest.
  orders.keep("a", page("first"));
  orders.keep("c", page("third"));
  expect(orders.seen("b")).toBeUndefined();
  expect(orders.seen("a")).toEqual([[{ id: "first" }]]);
  expect(orders.seen(undefined)).toBeUndefined();
});
it("bounds identifiers without changing the original list", () => {
  const rows = Array.from({ length: 55 }, (_, index) => ({
    id: `entry-${index}`,
  }));
  expect(
    pageOrder({ view: { blocks: [{ type: "list", items: rows }] } }),
  ).toEqual([rows.slice(0, 40)]);
});

it("knows when rows stand elsewhere than someone saw them, and not when only their words changed", () => {
  const page = (...items: { id: string; title?: string }[]): unknown => ({
    view: { blocks: [{ type: "list", items }] },
  });
  const seen = pageOrder(page({ id: "a", title: "Old" }, { id: "b" }));
  expect(movedSince(seen, page({ id: "a", title: "New" }, { id: "b" }))).toBe(
    false,
  );
  expect(movedSince(seen, page({ id: "b" }, { id: "a" }))).toBe(true);
  expect(movedSince(seen, page({ id: "b" }))).toBe(true);
});
