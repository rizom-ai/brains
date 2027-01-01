import { describe, expect, it } from "bun:test";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  createBuiltInStudioWorkspaceRegistration,
  defineEntityCatalog,
  defineStudioWorkspace,
  defineWorkspaceAction,
  safeParseRuntimeDashboardWidgetData,
  safeParseRuntimeStudioOperatorView,
  type StudioWorkspaceActor,
} from "../src";
import {
  safeParseRuntimeDashboardDigest,
  safeParseRuntimeDashboardOperatorView,
} from "../src/operator/operator-view-runtime";
import { createMockShell, createServicePluginContext } from "../test";

/** A page as Studio draws it, holding these blocks. */
function drawn(
  blocks: readonly unknown[],
  head: Record<string, unknown> = {},
): ReturnType<typeof safeParseRuntimeStudioOperatorView> {
  return safeParseRuntimeStudioOperatorView(
    { title: "Harbor", ...head, blocks },
    { actions: [], permission: "trusted" },
  );
}

const rows = (count: number): { id: string; title: string }[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `row-${index}`,
    title: `Row ${index}`,
  }));
const list = (
  items: unknown[],
  more: Record<string, unknown> = {},
): unknown => ({
  type: "list",
  id: "people",
  empty: "Nobody.",
  ...more,
  items,
});

const shown = (
  parsed: ReturnType<typeof safeParseRuntimeStudioOperatorView>,
): unknown => (parsed.success ? parsed.data.blocks : parsed);

describe("a view over its limits", () => {
  it("shows a text that is too long up to its limit, and the rest of the page as it is", () => {
    const long = "Long word ".repeat(60);
    const parsed = drawn([
      list([
        { id: "one", title: long, badges: [{ label: long }] },
        { id: "two", title: "Two" },
      ]),
      { type: "stats", items: [{ label: long, value: long }] },
      { type: "key-values", items: [{ label: "Note", value: long.repeat(4) }] },
    ]);
    const cutTo = (text: string, room: number): string =>
      `${text.slice(0, room - 1).trimEnd()}…`;
    expect(shown(parsed)).toEqual([
      list([
        {
          id: "one",
          title: cutTo(long, 500),
          badges: [{ label: cutTo(long, 160) }],
        },
        { id: "two", title: "Two" },
      ]),
      {
        type: "stats",
        items: [{ label: cutTo(long, 160), value: cutTo(long, 500) }],
      },
      {
        type: "key-values",
        items: [{ label: "Note", value: cutTo(long.repeat(4), 2_000) }],
      },
    ]);
  });

  it("leaves a text at its limit alone, and never cuts a character in two", () => {
    const fits = "a".repeat(160);
    const title = `${"a".repeat(158)}🌊🌊`;
    expect(
      shown(
        drawn([
          { type: "group", id: "a", label: fits, items: [] },
          { type: "group", id: "b", label: title, items: [] },
        ]),
      ),
    ).toMatchObject([{ label: fits }, { label: `${"a".repeat(158)}…` }]);
  });

  it("says how many more words a list of words has", () => {
    const tags = Array.from({ length: 32 }, (_, index) => `tag-${index}`);
    expect(
      shown(drawn([list([{ id: "one", title: "One", tags }])])),
    ).toMatchObject([{ items: [{ tags: [...tags.slice(0, 29), "+3 more"] }] }]);
  });

  it("shows the first rows of a list that is too long, and says so above it", () => {
    expect(shown(drawn([list([]), list(rows(204), { id: "long" })]))).toEqual([
      list([]),
      {
        type: "notice",
        text: "Harbor: the first 200 of 204 are shown here.",
      },
      list(rows(200), { id: "long" }),
    ]);
  });

  it("names the nearest thing a long list stands in, wherever it stands", () => {
    const parsed = drawn([
      {
        type: "tabs",
        id: "tabs",
        label: "Sections",
        defaultTab: "first",
        tabs: [
          { id: "first", label: "Members", blocks: [list(rows(201))] },
          {
            id: "second",
            label: "Work",
            blocks: [
              {
                type: "card",
                id: "card",
                label: "Queue",
                blocks: [
                  {
                    type: "matrix",
                    id: "board",
                    cells: [
                      {
                        id: "drafts",
                        label: "Drafts",
                        empty: "None.",
                        items: rows(101),
                      },
                      {
                        id: "sent",
                        label: "Sent",
                        empty: "None.",
                        items: rows(102),
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        type: "detail",
        id: "detail",
        queryKey: "selected",
        empty: "Select one.",
        master: list(rows(300)),
      },
    ]);
    expect(shown(parsed)).toMatchObject([
      {
        tabs: [
          {
            blocks: [
              { text: "Members: the first 200 of 201 are shown here." },
              { type: "list" },
            ],
          },
          {
            blocks: [
              {
                blocks: [
                  {
                    type: "notice",
                    text: "Drafts: the first 100 of 101 are shown here.\nSent: the first 100 of 102 are shown here.",
                  },
                  { type: "matrix" },
                ],
              },
            ],
          },
        ],
      },
      { text: "Harbor: the first 200 of 300 are shown here." },
      { type: "detail" },
    ]);
  });

  it("does so for everything a page counts", () => {
    const many = <T>(count: number, make: (index: number) => T): T[] =>
      Array.from({ length: count }, (_, index) => make(index));
    const text = (index: number): unknown => ({
      type: "text",
      id: `text-${index}`,
      text: "x",
    });
    const card = {
      type: "card",
      id: "card",
      label: "Inbox",
      summary: many(5, () => ({ label: "open", value: 7 })),
      blocks: [text(0)],
    };
    const noticeIn = (
      blocks: readonly unknown[],
      head?: Record<string, unknown>,
    ): string | undefined =>
      JSON.stringify(drawn(blocks, head)).match(
        /[^"]*the first \d+ of \d+ are shown here\./,
      )?.[0];

    expect(
      noticeIn([
        {
          type: "timeline",
          id: "day",
          label: "Today",
          start: "2026-07-10T16:40:00.000Z",
          end: "2026-07-11T16:40:00.000Z",
          items: many(501, (index) => ({
            id: `event-${index}`,
            at: "2026-07-11T16:28:00.000Z",
            title: "x",
          })),
        },
      ]),
    ).toBe("Today: the first 500 of 501 are shown here.");
    expect(
      noticeIn([
        {
          type: "month",
          id: "grid",
          label: "March 2027",
          month: "2027-03",
          items: many(501, (index) => ({
            id: `event-${index}`,
            day: "2027-03-11",
            title: "x",
          })),
        },
      ]),
    ).toBe("March 2027: the first 500 of 501 are shown here.");
    expect(
      noticeIn([
        { type: "columns", id: "days", primary: many(51, text), aside: [] },
      ]),
    ).toBe("Harbor: the first 49 of 51 are shown here.");
    expect(noticeIn([card])).toBe("Inbox: the first 4 of 5 are shown here.");
    expect(
      noticeIn([text(0)], {
        facts: many(7, (index) => ({ label: `Fact ${index}` })),
      }),
    ).toBe("Harbor: the first 6 of 7 are shown here.");
  });

  it("keeps room for the notice in a page full of blocks", () => {
    const blocks = Array.from({ length: 50 }, (_, index) =>
      list(rows(index === 3 ? 201 : 1), { id: `list-${index}` }),
    );
    const parsed = drawn(blocks);
    expect(parsed.success && parsed.data.blocks).toHaveLength(50);
    expect(JSON.stringify(parsed)).toContain(
      "Harbor: the first 200 of 201 are shown here.",
    );
    expect(JSON.stringify(parsed)).toContain(
      "Harbor: the first 49 of 51 are shown here.",
    );
  });

  it("keeps what a row, a link and a choice stand for whole", () => {
    const id = "an-entry-filed-under-its-title-".repeat(40);
    const posts = defineEntityCatalog({ id: "posts", label: "Posts" });
    const people = Array.from({ length: 300 }, (_, index) => ({
      value: `${id}${index}`,
      label: `Person ${index}`,
    }));
    const parsed = drawn([
      list([
        { id, title: "One", link: { catalog: posts, entityType: "post", id } },
      ]),
      {
        type: "links",
        items: [
          {
            label: "Search",
            target: { launch: { target: "ask-in-chat", question: id } },
          },
          {
            label: "Away",
            target: { external: `https://harbor.example/${id}` },
          },
          { label: "Here", target: { query: { selected: id } } },
        ],
      },
      {
        type: "query",
        id: "query",
        search: { key: "q", label: "Search", value: id },
        controls: [
          { key: "person", label: "Person", value: id, options: people },
        ],
      },
    ]);
    expect(parsed.success && parsed.shortened).toBeUndefined();
    expect(shown(parsed)).toMatchObject([
      { items: [{ id, link: { id } }] },
      {
        items: [
          { target: { launch: { question: id } } },
          { target: { href: `https://harbor.example/${id}` } },
          { target: { query: { selected: id } } },
        ],
      },
      { search: { value: id }, controls: [{ value: id, options: people }] },
    ]);
  });

  it("names no point a map has no room for", () => {
    const at = { x: 0.5, y: 0.5 };
    const block = {
      type: "spatial",
      layout: "cartesian",
      id: "map",
      label: "Topics",
      description: "Topics by nearness.",
      points: Array.from({ length: 502 }, (_, index) => ({
        id: `point-${index}`,
        label: `Point ${index}`,
        category: "topic",
        ...at,
      })),
      zones: [
        {
          id: "zone",
          label: "Zone",
          ...at,
          memberIds: ["point-0", "point-501"],
        },
      ],
      relationships: [
        { sourceId: "point-0", targetId: "zone" },
        { sourceId: "point-0", targetId: "point-501" },
      ],
      legend: [],
    };
    const cartesian = safeParseRuntimeDashboardOperatorView({
      blocks: [block],
    });
    expect(cartesian).toMatchObject({
      success: true,
      data: {
        blocks: [
          { text: "Topics: the first 500 of 502 are shown here." },
          {
            zones: [{ memberIds: ["point-0"] }],
            relationships: [{ sourceId: "point-0", targetId: "zone" }],
          },
        ],
      },
    });

    const radial = safeParseRuntimeDashboardOperatorView({
      blocks: [
        {
          type: "spatial",
          layout: "radial",
          id: "network",
          label: "Network",
          description: "Contacts by nearness.",
          centerLabel: "Us",
          centerKind: "identity",
          points: Array.from({ length: 501 }, (_, index) => ({
            id: `peer-${index}`,
            label: `Peer ${index}`,
            kind: "agent",
            status: "approved",
            distance: 0.5,
            bearing: 10,
            relatedIds: ["peer-0", "peer-500"],
          })),
          clusters: [
            { id: "kept", label: "Kept", memberIds: ["peer-0", "peer-1"] },
            { id: "lost", label: "Lost", memberIds: ["peer-0", "peer-500"] },
          ],
          strata: [{ id: "near", label: "Near", maxDistance: 1 }],
          legend: [],
        },
      ],
    });
    expect(radial).toMatchObject({
      success: true,
      data: {
        blocks: [
          { text: "Network: the first 500 of 501 are shown here." },
          { clusters: [{ id: "kept" }] },
        ],
      },
    });
    expect(JSON.stringify(radial)).not.toContain("peer-500");
  });

  it("reaches the dashboard's view and its digest as well", () => {
    const long = "a".repeat(600);
    expect(
      safeParseRuntimeDashboardWidgetData({
        view: { blocks: [list(rows(201))] },
        digest: { items: [{ label: "People", value: long }] },
      }),
    ).toMatchObject({
      success: true,
      data: {
        view: {
          blocks: [
            { text: "The first 200 of 201 are shown here." },
            { type: "list" },
          ],
        },
        digest: { items: [{ value: `${"a".repeat(499)}…` }] },
      },
    });
    // A digest has nowhere to say what it leaves out.
    expect(
      safeParseRuntimeDashboardDigest({
        items: Array.from({ length: 5 }, () => ({ label: "a", value: "b" })),
      }),
    ).toMatchObject({ success: false, issues: [{ path: ["items"] }] });
  });

  it("still refuses a view that is wrong in another way", () => {
    const long = "a".repeat(600);
    expect(drawn([list([{ id: "one", title: 3 }])]).success).toBe(false);
    expect(
      drawn([
        list([
          { id: "one", title: long },
          { id: "one", title: "Again" },
        ]),
      ]),
    ).toMatchObject({
      success: false,
      issues: [{ message: 'List item id "one" is duplicated' }],
    });
    expect(drawn([{ type: "unknown", text: long }]).success).toBe(false);
  });
});

const member: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "member",
  actor: { kind: "user", userId: "member" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const rename = defineWorkspaceAction({
  name: "rename",
  label: "Rename",
  input: z.object({
    id: z.string().max(20),
    name: z.string().max(20),
    near: z.array(z.string()).max(1),
  }),
  output: z.object({ name: z.string() }),
});

describe("a workspace that holds more than a page has room for", () => {
  async function opened(names: readonly string[]): Promise<{
    open(): Promise<unknown>;
    act(input: unknown): Promise<unknown>;
    log: string[];
  }> {
    const log: string[] = [];
    const logger = createMockLogger();
    logger.info = (message): void => {
      log.push(message);
    };
    const definition = defineStudioWorkspace({
      id: "names",
      label: "Names",
      permission: "trusted",
      data: z.object({ names: z.array(z.string()) }),
      actions: [rename],
      view: ({ data }) => ({
        blocks: [
          {
            type: "list",
            id: "names",
            empty: "None.",
            items: data.names.map((name, index) => ({
              id: `name-${index}`,
              title: name,
              actions: [
                {
                  action: rename,
                  input: { id: "one", name, near: [...data.names] },
                },
                {
                  action: rename,
                  input: { id: "one", name, near: [...data.names] },
                  form: {
                    fields: {
                      name: { label: "Name", control: "text" as const },
                    },
                  },
                },
              ],
            })),
          },
        ],
      }),
    });
    const registration = createBuiltInStudioWorkspaceRegistration({
      definition,
      context: createServicePluginContext(createMockShell({ logger }), "names"),
      bind: (context) =>
        definition.bind(context, {
          load: () => ({ names: [...names] }),
          actions: [
            rename.bind(context, ({ input }) => ({ name: input.name })),
          ],
        }),
    });
    return {
      open: async () => registration.dataProvider(member),
      act: async (input) =>
        registration.actionHandler?.({ actionId: "rename", input }, member),
      log,
    };
  }

  it("says in the log which page shortened what, once", async () => {
    const { open, log } = await opened(["a".repeat(600), "b".repeat(600)]);
    await open();
    await open();
    expect(log.filter((line) => line.includes("shortened"))).toEqual([
      'Service "names" package "names" Studio workspace "names" shows what is over its limit shortened: blocks.items.title',
    ]);
  });

  it("opens with an action about something longer than it takes, which then says why it refuses", async () => {
    const name = "A name longer than twenty characters";
    const { open, act } = await opened([name, "Short"]);
    expect(await open()).toMatchObject({
      view: {
        blocks: [
          {
            items: [
              { actions: [{ input: { name } }, { input: { name }, form: {} }] },
              { title: "Short" },
            ],
          },
        ],
      },
    });
    const refused = await act({ id: "one", name, near: [] }).catch(
      (error: unknown) => error,
    );
    expect(refused).toMatchObject({ code: "invalid_input" });
    expect(await act({ id: "one", name: "Short", near: [] })).toEqual({
      name: "Short",
    });
  });
});
