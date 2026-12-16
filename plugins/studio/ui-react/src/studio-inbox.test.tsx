import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { inboxFilter, phoneInbox } from "./studio-inbox";

test("priority filters the entire source and clear drops source facets, not page size", () => {
  const query = {
    sourceId: "mail",
    "facet.mailbox": "ops",
    selected: "mail:1",
    limit: 10,
    offset: 20,
    urgency: "normal",
  };
  const high = inboxFilter(query, false);
  expect(high).toEqual({
    sourceId: "mail",
    "facet.mailbox": "ops",
    limit: 10,
    offset: 0,
    urgency: "high",
  });
  expect(inboxFilter(high, false)).not.toHaveProperty("urgency");
  expect(inboxFilter(high, true)).toEqual({ limit: 10, offset: 0 });
  expect(query.selected).toBe("mail:1");
});

test("a filtered phone inbox still reports unavailable sources and keeps their notices", () => {
  const notice = {
    type: "notice" as const,
    id: "offline",
    text: "Mail unavailable",
  };
  const projection = phoneInbox(
    {
      view: {
        title: "Inbox",
        blocks: [
          {
            type: "stats",
            id: "inbox-summary",
            items: [
              { label: "Open", value: 8 },
              { label: "High priority", value: 3 },
              { label: "Matching", value: 1 },
              { label: "Sources online", value: "1 of 2", tone: "warn" },
            ],
          },
          notice,
        ],
      },
    },
    { urgency: "high" },
    () => {},
  );
  expect(projection?.data.view.blocks).toEqual([notice]);
  const html = renderToStaticMarkup(projection?.summary);
  expect(html).toContain("1 of 8 open");
  expect(html).toContain("1 of 2");
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('aria-label="Clear inbox filters"');
  expect(
    phoneInbox({ view: { title: "Inbox", blocks: [notice] } }, {}, () => {}),
  ).toBeNull();
});
