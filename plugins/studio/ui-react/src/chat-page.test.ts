import { expect, it } from "bun:test";
import { chatPageTarget } from "./page-presentation";
const page = {
  id: "fixture:exhibitions",
  asks: true as const,
  presentTool: "fixture_read",
  urlQuery: true as const,
};
const query = { project: "Harbor + Fair #2", view: "board" };
const read = {
  toolName: "fixture_read",
  args: { present: true },
  data: { pageView: { total: 3, query } },
};
it("discovers the real page by its live read, not a provider name or assistant text", () => {
  expect(chatPageTarget([page], [read])).toEqual({ id: page.id, query });
  expect(chatPageTarget([], [read])).toBeUndefined();
  expect(
    chatPageTarget([{ ...page, asks: undefined }], [read]),
  ).toBeUndefined();
  expect(chatPageTarget([page], [{ ...read, args: {} }])).toBeUndefined();
  expect(
    chatPageTarget([page, { ...page, id: "other" }], [read]),
  ).toBeUndefined();
  // It read once more: the last view is the one it answers about.
  const board = {
    ...read,
    data: { pageView: { total: 9, query: { view: "board" } } },
  };
  expect(chatPageTarget([page], [read, board])).toEqual({
    id: page.id,
    query: { view: "board" },
  });
});
it("drops or replaces a filter when asked, but cannot substitute a page or supply a navigation URL", () => {
  const current = { id: page.id, query };
  expect(
    chatPageTarget([page], [read], { ...current, id: "different" }),
  ).toBeUndefined();
  const asked = (target: Record<string, string>): unknown =>
    chatPageTarget(
      [page],
      [{ ...read, data: { pageView: { query: target, total: 1 } } }],
      current,
    );
  for (const target of [{ view: "list" }, { ...query, project: "Elsewhere" }])
    expect(asked(target)).toEqual({ id: page.id, query: target });
  expect(asked({ ...query, id: "another" })).toBeUndefined();
});
