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
  expect(chatPageTarget([page], [read, read])).toBeUndefined();
});
it("cannot drop the current project, substitute a page or supply a navigation URL", () => {
  const current = { id: page.id, query };
  expect(
    chatPageTarget([page], [read], { ...current, id: "different" }),
  ).toBeUndefined();
  for (const target of [
    { view: "list" },
    { ...query, id: "another" },
    { ...query, project: "Elsewhere" },
  ])
    expect(
      chatPageTarget(
        [page],
        [{ ...read, data: { pageView: { query: target, total: 1 } } }],
        current,
      ),
    ).toBeUndefined();
});
