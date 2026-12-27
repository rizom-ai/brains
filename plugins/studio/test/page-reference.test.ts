import { it, expect } from "bun:test";
import { pageVersion, pageOrder } from "../src/page-reference";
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
    { id: "meeting", day: "2027-03-01" },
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
  ).toEqual([["due", "meeting"], ["late"], ["a"], ["b"]]);
});
it("bounds identifiers without changing the original list", () => {
  const rows = Array.from({ length: 55 }, (_, index) => ({
    id: `entry-${index}`,
  }));
  expect(
    pageOrder({ view: { blocks: [{ type: "list", items: rows }] } }),
  ).toEqual([rows.slice(0, 40).map((r) => r.id)]);
});
