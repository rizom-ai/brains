import { createMockShell } from "../src/test/mock-shell";
import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  defineEntityCatalog,
  defineStudioWorkspace,
  defineServicePlugin,
  defineWorkspaceAction,
  instantiatePluginPackageDefinition,
  safeParseRuntimeStudioOperatorView,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "../src";
import { recordStudioWorkspaces } from "../src/test/record-studio-workspaces";

it("retains full diagnostic source text beyond the prose limit while enforcing the source-text bound", () => {
  const detail = "retained diagnostic\n".repeat(5000);
  const view = {
    blocks: [
      {
        type: "notice",
        title: "Build failed",
        text: "Review the diagnostics.",
        details: [detail],
      },
    ],
  };
  expect(
    safeParseRuntimeStudioOperatorView(view, {
      actions: [],
      permission: "trusted",
    }),
  ).toMatchObject({ success: true, data: view });
  expect(
    safeParseRuntimeStudioOperatorView(
      { blocks: [{ ...view.blocks[0], details: [detail + "!"] }] },
      { actions: [], permission: "trusted" },
    ).success,
  ).toBe(false);
  expect(
    safeParseRuntimeStudioOperatorView(
      { blocks: [{ ...view.blocks[0], text: "x".repeat(4001) }] },
      { actions: [], permission: "trusted" },
    ).success,
  ).toBe(false);
});

it("lets a card carry up to four summary figures", () => {
  const card = (summary: unknown[]): unknown => ({
    blocks: [
      {
        type: "card",
        id: "inbox",
        label: "Inbox",
        presentation: "disclosure",
        summary,
        blocks: [],
      },
    ],
  });
  const figure = { label: "open", value: 7, tone: "warn" };
  expect(
    safeParseRuntimeStudioOperatorView(card([figure]), {
      actions: [],
      permission: "trusted",
    }),
  ).toMatchObject({ success: true, data: { blocks: [{ summary: [figure] }] } });
  expect(
    safeParseRuntimeStudioOperatorView(card(Array(5).fill(figure)), {
      actions: [],
      permission: "trusted",
    }).success,
  ).toBe(false);
});

it("accepts a timeline of dated events within a forward window", () => {
  const timeline = (block: Record<string, unknown>): unknown => ({
    blocks: [
      {
        type: "timeline",
        id: "day",
        label: "Last 24 hours",
        start: "2026-07-10T16:40:00.000Z",
        end: "2026-07-11T16:40:00.000Z",
        items: [
          {
            id: "event",
            at: "2026-07-11T16:28:00.000Z",
            title: "Note updated",
            tone: "good",
            target: "row",
          },
        ],
        ...block,
      },
    ],
  });
  const parse = (input: unknown): boolean =>
    safeParseRuntimeStudioOperatorView(input, {
      actions: [],
      permission: "trusted",
    }).success;

  expect(parse(timeline({}))).toBe(true);
  expect(parse(timeline({ end: "2026-07-10T16:40:00.000Z" }))).toBe(false);
  expect(
    parse(timeline({ items: [{ id: "event", at: "yesterday", title: "x" }] })),
  ).toBe(false);
  expect(
    parse(
      timeline({
        items: Array.from({ length: 501 }, (_, index) => ({
          id: `event-${index}`,
          at: "2026-07-11T16:28:00.000Z",
          title: "x",
        })),
      }),
    ),
  ).toBe(false);
});

it("accepts a heading and a list for every day of a month", () => {
  const days = (count: number): boolean =>
    safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "columns",
            id: "days",
            primary: Array.from({ length: count }, (_, index) => ({
              type: "text",
              id: `day-${index}`,
              text: "x",
            })),
            aside: [],
          },
        ],
      },
      { actions: [], permission: "trusted" },
    ).success;
  expect(days(31)).toBe(true);
  expect(days(51)).toBe(false);
});

it("accepts a month of events placed on their days", () => {
  const month = (block: Record<string, unknown>): unknown => ({
    blocks: [
      {
        type: "month",
        id: "grid",
        label: "March 2027",
        month: "2027-03",
        today: "2027-03-10",
        items: [
          {
            id: "kickoff",
            day: "2027-03-11",
            title: "Kickoff",
            time: "10:00",
            tone: "good",
            target: "row",
          },
        ],
        ...block,
      },
    ],
  });
  const parse = (input: unknown): boolean =>
    safeParseRuntimeStudioOperatorView(input, {
      actions: [],
      permission: "trusted",
    }).success;

  expect(parse(month({}))).toBe(true);
  // An event can open something: its link reaches the page resolved.
  const linked = safeParseRuntimeStudioOperatorView(
    month({
      items: [
        {
          id: "talk",
          day: "2027-03-12",
          title: "Talk",
          link: { external: "https://events.example/talk" },
        },
      ],
    }),
    { actions: [], permission: "trusted" },
  );
  expect(linked).toMatchObject({
    success: true,
    data: {
      blocks: [
        {
          items: [
            {
              id: "talk",
              link: { kind: "external", href: "https://events.example/talk" },
            },
          ],
        },
      ],
    },
  });
  expect(
    parse(
      month({
        items: [
          {
            id: "talk",
            day: "2027-03-12",
            title: "Talk",
            link: { external: "javascript:alert(1)" },
          },
        ],
      }),
    ),
  ).toBe(false);
  expect(parse(month({ today: undefined }))).toBe(true);
  expect(parse(month({ chosen: "2027-03-12" }))).toBe(true);
  expect(parse(month({ chosen: "the twelfth" }))).toBe(false);
  expect(parse(month({ month: "2027-13" }))).toBe(false);
  expect(parse(month({ month: "March" }))).toBe(false);
  expect(
    parse(month({ items: [{ id: "event", day: "tomorrow", title: "x" }] })),
  ).toBe(false);
  expect(
    parse(
      month({
        items: Array.from({ length: 501 }, (_, index) => ({
          id: `event-${index}`,
          day: "2027-03-11",
          title: "x",
        })),
      }),
    ),
  ).toBe(false);
});

it("lets list items carry the time they happened, read as a log", () => {
  const log = (at: string): unknown => ({
    blocks: [
      {
        type: "list",
        id: "log",
        presentation: "log",
        empty: "Nothing happened.",
        items: [{ id: "event", title: "Note updated", at }],
      },
    ],
  });
  expect(
    safeParseRuntimeStudioOperatorView(log("2026-07-11T16:28:00.000Z"), {
      actions: [],
      permission: "trusted",
    }),
  ).toMatchObject({
    success: true,
    data: { blocks: [{ items: [{ at: "2026-07-11T16:28:00.000Z" }] }] },
  });
  expect(
    safeParseRuntimeStudioOperatorView(log("this morning"), {
      actions: [],
      permission: "trusted",
    }).success,
  ).toBe(false);
});

it("keeps a view's status facts and bounds how many it may carry", () => {
  const facts = [
    { label: "Brain running", tone: "good" },
    { label: "Queue idle" },
  ];
  expect(
    safeParseRuntimeStudioOperatorView(
      { facts, blocks: [] },
      { actions: [], permission: "trusted" },
    ),
  ).toMatchObject({ success: true, data: { facts } });
  expect(
    safeParseRuntimeStudioOperatorView(
      {
        facts: Array.from({ length: 7 }, (_, index) => ({
          label: `Fact ${index}`,
        })),
        blocks: [],
      },
      { actions: [], permission: "trusted" },
    ).success,
  ).toBe(false);
});

function instantiate(
  definition: Parameters<typeof instantiatePluginPackageDefinition>[0],
): NonNullable<ReturnType<typeof instantiatePluginPackageDefinition>[number]> {
  const [plugin] = instantiatePluginPackageDefinition(
    definition,
    {},
    { name: "@fixture/reading-operator", version: "0.1.0" },
  );
  if (!plugin) throw new Error("Service plugin was not created");
  return plugin;
}

function actor(
  permission: "public" | "trusted" | "admin",
): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId: `actor-${permission}`,
    actor: { kind: "user", userId: `actor-${permission}` },
    userPermissionLevel: permission,
    visibilityScope:
      permission === "public"
        ? "public"
        : permission === "trusted"
          ? "shared"
          : "restricted",
    isAnchor: permission === "admin",
  };
}

const refresh = defineWorkspaceAction({
  name: "refresh",
  label: "Refresh",
  permission: "trusted",
  input: z.object({ id: z.string() }),
  output: z.object({ refreshed: z.string() }),
});

const workspace = defineStudioWorkspace({
  id: "library",
  label: "Library",
  permission: "trusted",
  data: z.object({ count: z.number() }),
  actions: [refresh],
  view: ({ data }) => ({
    title: `${data.count} saved`,
    blocks: [
      {
        type: "stats",
        items: [{ label: "Saved", value: data.count }],
      },
      {
        type: "table",
        id: "saved",
        empty: "Nothing saved.",
        columns: [{ key: "title", label: "Title" }],
        rows: [
          {
            id: "saved",
            cells: { title: "Saved item" },
            actions: [{ action: refresh, input: { id: "saved" } }],
          },
        ],
      },
    ],
  }),
});

describe("declarative Studio workspace runtime", () => {
  it("registers after setup and validates views and typed actions", async () => {
    let factories = 0;
    const definition = defineServicePlugin(
      {
        id: "reading-operator",
        config: z.object({}),
        setup: () => ({ offset: 4 }),
      },
      {
        studioWorkspaces: (context) => {
          factories += 1;
          const action = refresh.bind(context, ({ input, state }) => ({
            refreshed: `${input.id}:${state.offset}`,
          }));
          return [
            workspace.bind(context, {
              actions: [action],
              load: ({ state }) => ({ count: state.offset }),
            }),
          ];
        },
      },
    );
    const shell = createMockShell({
      logger: createSilentLogger("declarative-studio-runtime"),
    });
    const { registered: registrations, withdrawn: unregistrations } =
      recordStudioWorkspaces(shell);

    const plugin = instantiate(definition);
    await plugin.register(shell);
    expect(factories).toBe(0);
    await plugin.finalizeRegistration?.();

    expect(factories).toBe(1);
    expect(registrations).toHaveLength(1);
    const registration = registrations[0];
    if (!registration) throw new Error("Workspace was not registered");
    expect(registration).toMatchObject({
      label: "Library",
      rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
      priority: 50,
      permission: "trusted",
      entityTypes: [],
    });
    expect(registration.id).toEndWith(":library");
    expect(await registration.accessHandler(actor("public"))).toBeFalse();
    expect(await registration.accessHandler(actor("trusted"))).toBeTrue();

    expect(
      await registration.dataProvider(
        actor("trusted"),
        {},
        new AbortController().signal,
      ),
    ).toEqual({
      view: {
        title: "4 saved",
        blocks: [
          {
            type: "stats",
            items: [{ label: "Saved", value: 4 }],
          },
          {
            type: "table",
            id: "saved",
            empty: "Nothing saved.",
            columns: [{ key: "title", label: "Title" }],
            rows: [
              {
                id: "saved",
                cells: { title: "Saved item" },
                actions: [
                  {
                    actionId: "refresh",
                    label: "Refresh",
                    input: { id: "saved" },
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    expect(
      await registration.actionHandler?.(
        { actionId: "refresh", input: { id: "saved" } },
        actor("trusted"),
        new AbortController().signal,
      ),
    ).toEqual({ refreshed: "saved:4" });
    await expect(
      registration.actionHandler?.(
        { actionId: "refresh", input: { id: 4 } },
        actor("trusted"),
      ),
    ).rejects.toThrow('action "refresh" received invalid input');

    await plugin.shutdown?.();
    expect(unregistrations).toEqual([
      {
        pluginId: registration.pluginId,
        workspaceId: registration.id,
      },
    ]);
  });

  it("rejects host-normalized links from author workspace views", () => {
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "list",
              id: "forged-links",
              empty: "No links.",
              items: [
                {
                  id: "forged",
                  title: "Forged",
                  link: {
                    kind: "entity",
                    entityType: "private-record",
                    id: "forged",
                  },
                },
              ],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [
        {
          path: ["blocks", 0, "items", 0, "link"],
          message: expect.stringContaining("normalized host target"),
        },
      ],
    });
  });

  it("rejects host-normalized links nested in columns and cards", () => {
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "columns",
              id: "forged-layout",
              primary: [
                {
                  type: "card",
                  id: "forged-card",
                  label: "Forged card",
                  presentation: "disclosure",
                  blocks: [
                    {
                      type: "links",
                      id: "forged-links",
                      items: [
                        {
                          label: "Forged",
                          target: {
                            kind: "entity",
                            entityType: "private-record",
                            id: "forged",
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
              aside: [],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [
        {
          path: ["blocks", 0, "primary", 0, "blocks", 0, "items", 0, "target"],
          message: expect.stringContaining("normalized host target"),
        },
      ],
    });
  });

  it("rejects query schemas without an empty/default host state", async () => {
    const requiredQuery = z.object({ selected: z.string() });
    const requiredWorkspace = defineStudioWorkspace({
      id: "required-query",
      label: "Required query",
      permission: "trusted",
      query: requiredQuery,
      data: z.object({ selected: z.string() }),
      actions: [],
      view: () => ({ blocks: [] }),
    });
    const definition = defineServicePlugin(
      {
        id: "required-query-studio",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => [
          requiredWorkspace.bind(context, {
            actions: [],
            load: ({ query }) => query.get(requiredQuery),
          }),
        ],
      },
    );
    const shell = createMockShell();
    const { registered } = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);

    await expect(plugin.finalizeRegistration?.()).rejects.toThrow(
      "query schema without a valid empty/default state",
    );
    expect(registered).toHaveLength(0);
    await plugin.shutdown?.();
  });

  it("validates typed query state before loading workspace data", async () => {
    const querySchema = z.object({
      source: z.string().default("all"),
      offset: z.coerce.number().int().nonnegative().default(0),
    });
    const queriedWorkspace = defineStudioWorkspace({
      id: "queried",
      label: "Queried",
      permission: "trusted",
      query: querySchema,
      data: z.object({ source: z.string(), offset: z.number() }),
      actions: [],
      view: ({ data }) => ({
        blocks: [
          {
            type: "key-values",
            items: [
              { label: "Source", value: data.source },
              { label: "Offset", value: data.offset },
            ],
          },
        ],
      }),
    });
    const definition = defineServicePlugin(
      {
        id: "query-studio",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => [
          queriedWorkspace.bind(context, {
            actions: [],
            load: ({ query }) => query.get(querySchema),
          }),
        ],
      },
    );
    const shell = createMockShell();
    const recorded = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();
    const [registration] = recorded.registered;
    if (!registration) throw new Error("Query workspace was not registered");

    expect(registration.urlQuery).toBeTrue();
    expect(
      await registration.dataProvider(actor("trusted"), {
        source: "mail",
        offset: "2",
      }),
    ).toMatchObject({
      view: {
        blocks: [
          {
            type: "key-values",
            items: [
              { label: "Source", value: "mail" },
              { label: "Offset", value: 2 },
            ],
          },
        ],
      },
    });
    await expect(
      registration.dataProvider(actor("trusted"), { offset: "bad" }),
    ).rejects.toThrow("invalid query state");
    await plugin.shutdown?.();
  });

  it("binds prepared confirmations to caller, action, input, revision, expiry, and one use", async () => {
    const preparedAction = defineWorkspaceAction({
      name: "publish",
      label: "Publish",
      permission: "trusted",
      confirmation: { kind: "prepared" },
      input: z.object({ id: z.string() }),
      output: z.object({ completed: z.string() }),
    });
    const alternateAction = defineWorkspaceAction({
      name: "alternate",
      label: "Alternate",
      permission: "trusted",
      confirmation: { kind: "prepared" },
      input: z.object({ id: z.string() }),
      output: z.object({ completed: z.string() }),
    });
    const preparedWorkspace = defineStudioWorkspace({
      id: "prepared",
      label: "Prepared",
      permission: "trusted",
      data: z.object({}),
      actions: [preparedAction, alternateAction],
      view: () => ({ blocks: [] }),
    });
    let revision = "revision-1";
    let executions = 0;
    const definition = defineServicePlugin(
      {
        id: "prepared-studio",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => {
          const execute = ({
            input,
          }: {
            input: { id: string };
          }): { completed: string } => {
            executions += 1;
            return { completed: input.id };
          };
          const prepare = ({
            input,
          }: {
            input: { id: string };
          }): { summary: string; revision: string } => ({
            summary: `Publish ${input.id}?`,
            revision,
          });
          return [
            preparedWorkspace.bind(context, {
              actions: [
                preparedAction.bind(context, execute, prepare),
                alternateAction.bind(context, execute, prepare),
              ],
              load: () => ({}),
            }),
          ];
        },
      },
    );
    const shell = createMockShell();
    const recorded = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();
    const [registration] = recorded.registered;
    if (!registration?.actionHandler) {
      throw new Error("Prepared workspace was not registered");
    }
    const act = registration.actionHandler;
    const prepare = async (id: string): Promise<string> => {
      const response = await act(
        { actionId: "publish", input: { id }, mode: "prepare" },
        actor("trusted"),
      );
      if (
        typeof response !== "object" ||
        response === null ||
        !("token" in response) ||
        typeof response.token !== "string"
      ) {
        throw new Error("Prepared token was not returned");
      }
      return response.token;
    };

    const callerToken = await prepare("one");
    await expect(
      act(
        {
          actionId: "publish",
          input: { id: "one" },
          confirmationToken: callerToken,
        },
        actor("admin"),
      ),
    ).rejects.toThrow("invalid or stale");

    const actionToken = await prepare("one");
    await expect(
      act(
        {
          actionId: "alternate",
          input: { id: "one" },
          confirmationToken: actionToken,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");

    const inputToken = await prepare("one");
    await expect(
      act(
        {
          actionId: "publish",
          input: { id: "two" },
          confirmationToken: inputToken,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");

    const revisionToken = await prepare("one");
    revision = "revision-2";
    await expect(
      act(
        {
          actionId: "publish",
          input: { id: "one" },
          confirmationToken: revisionToken,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");

    const originalNow = Date.now;
    let now = originalNow();
    Date.now = (): number => now;
    try {
      const expiredToken = await prepare("one");
      now += 6 * 60 * 1_000;
      await expect(
        act(
          {
            actionId: "publish",
            input: { id: "one" },
            confirmationToken: expiredToken,
          },
          actor("trusted"),
        ),
      ).rejects.toThrow("invalid or stale");
    } finally {
      Date.now = originalNow;
    }

    const successToken = await prepare("one");
    expect(
      await act(
        {
          actionId: "publish",
          input: { id: "one" },
          confirmationToken: successToken,
        },
        actor("trusted"),
      ),
    ).toEqual({ completed: "one" });
    await expect(
      act(
        {
          actionId: "publish",
          input: { id: "one" },
          confirmationToken: successToken,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");
    expect(executions).toBe(1);

    const oldestToken = await prepare("bounded-oldest");
    for (let index = 0; index < 1_000; index += 1) {
      await prepare(`bounded-${index}`);
    }
    await expect(
      act(
        {
          actionId: "publish",
          input: { id: "bounded-oldest" },
          confirmationToken: oldestToken,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");

    await plugin.shutdown?.();
  });

  it("runs a conditional action unconfirmed without a token, and tells execute when one covered it", async () => {
    const conditional = defineWorkspaceAction({
      name: "clear",
      label: "Clear",
      permission: "trusted",
      confirmation: { kind: "prepared", conditional: true },
      input: z.object({ id: z.string() }),
      output: z.object({ confirmed: z.boolean() }),
    });
    const workspace = defineStudioWorkspace({
      id: "conditional",
      label: "Conditional",
      permission: "trusted",
      data: z.object({}),
      actions: [conditional],
      view: () => ({ blocks: [] }),
    });
    const definition = defineServicePlugin(
      { id: "conditional-studio", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          workspace.bind(context, {
            actions: [
              conditional.bind(
                context,
                ({ confirmed }) => ({ confirmed }),
                ({ input }) => ({
                  summary: `Clear ${input.id}?`,
                  revision: "1",
                }),
              ),
            ],
            load: () => ({}),
          }),
        ],
      },
    );
    const shell = createMockShell();
    const recorded = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();
    const act = recorded.registered[0]?.actionHandler;
    if (!act) throw new Error("Conditional workspace was not registered");

    expect(
      await act({ actionId: "clear", input: { id: "a" } }, actor("trusted")),
    ).toEqual({ confirmed: false });
    const prepared = z
      .object({ token: z.string() })
      .parse(
        await act(
          { actionId: "clear", input: { id: "a" }, mode: "prepare" },
          actor("trusted"),
        ),
      );
    expect(
      await act(
        {
          actionId: "clear",
          input: { id: "a" },
          confirmationToken: prepared.token,
        },
        actor("trusted"),
      ),
    ).toEqual({ confirmed: true });
    await expect(
      act(
        {
          actionId: "clear",
          input: { id: "a" },
          confirmationToken: prepared.token,
        },
        actor("trusted"),
      ),
    ).rejects.toThrow("invalid or stale");

    await plugin.shutdown?.();
  });

  it("keeps a page from workspace_read and workspace_run when its package offers the agent its own tools", async () => {
    const ownTools = defineStudioWorkspace({
      id: "own-tools",
      label: "Page",
      permission: "trusted",
      agent: false,
      data: z.object({}),
      actions: [],
      view: () => ({ blocks: [] }),
    });
    const shared = defineStudioWorkspace({
      id: "shared",
      label: "Page",
      permission: "trusted",
      data: z.object({}),
      actions: [],
      view: () => ({ blocks: [] }),
    });
    const definition = defineServicePlugin(
      { id: "agent-surface", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          ownTools.bind(context, { actions: [], load: () => ({}) }),
          shared.bind(context, { actions: [], load: () => ({}) }),
        ],
      },
    );
    const shell = createMockShell();
    const recorded = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();

    expect(
      recorded.registered.map((registration) => [
        registration.id.split(":").at(-1),
        registration.agent !== undefined,
      ]),
    ).toEqual([
      ["own-tools", false],
      ["shared", true],
    ]);

    await plugin.shutdown?.();
  });

  it("registers its workspaces without Studio, at no URL, but not in a worker", async () => {
    let factories = 0;
    const definition = defineServicePlugin(
      {
        id: "absent-studio",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => {
          factories += 1;
          const action = refresh.bind(context, ({ input }) => ({
            refreshed: input.id,
          }));
          return [
            workspace.bind(context, {
              actions: [action],
              load: () => ({ count: 0 }),
            }),
          ];
        },
      },
    );
    const shell = createMockShell({
      logger: createSilentLogger("absent-studio-runtime"),
    });
    const plugin = instantiate(definition);

    await plugin.register(shell);
    await plugin.finalizeRegistration?.();

    expect(factories).toBe(1);
    const registry = shell.getStudioWorkspaceRegistry();
    expect(
      registry.get("@fixture/reading-operator:absent-studio:library"),
    ).toBeDefined();
    expect(
      registry.workspaceUrlOf(
        "@fixture/reading-operator:absent-studio:library",
      ),
    ).toBeUndefined();
    await plugin.shutdown?.();

    const worker = createMockShell({
      logger: createSilentLogger("absent-studio-worker"),
    });
    const inWorker = instantiate(definition);
    await inWorker.register(worker, { executionOnly: true });
    await inWorker.finalizeRegistration?.();
    expect(factories).toBe(1);
    expect(
      worker
        .getStudioWorkspaceRegistry()
        .get("@fixture/reading-operator:absent-studio:library"),
    ).toBeUndefined();
    await inWorker.shutdown?.();
  });

  it("rejects duplicate local workspace IDs before host registration", async () => {
    const definition = defineServicePlugin(
      {
        id: "duplicate-studio",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => {
          const action = refresh.bind(context, ({ input }) => ({
            refreshed: input.id,
          }));
          return [
            workspace.bind(context, {
              actions: [action],
              load: () => ({ count: 0 }),
            }),
            workspace.bind(context, {
              actions: [action],
              load: () => ({ count: 0 }),
            }),
          ];
        },
      },
    );
    const shell = createMockShell({
      logger: createSilentLogger("duplicate-studio-runtime"),
    });
    const { registered } = recordStudioWorkspaces(shell);

    const plugin = instantiate(definition);
    await plugin.register(shell);
    await expect(plugin.finalizeRegistration?.()).rejects.toThrow(
      'registers Studio workspace "library" more than once',
    );
    expect(registered).toHaveLength(0);
  });
});

describe("Studio interface semantics", () => {
  it("normalizes section metadata and display labels without changing action identity or admission", () => {
    const view = {
      blocks: [
        {
          type: "card",
          id: "work",
          label: "Work",
          presentation: "feature",
          metadata: ["2 items"],
          blocks: [
            {
              type: "actions",
              items: [
                {
                  action: refresh,
                  label: "Refresh selected item",
                  input: { id: "selected" },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(
      safeParseRuntimeStudioOperatorView(view, {
        actions: [refresh],
        permission: "trusted",
      }),
    ).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            metadata: ["2 items"],
            presentation: "feature",
            blocks: [
              {
                items: [
                  {
                    actionId: "refresh",
                    label: "Refresh selected item",
                    input: { id: "selected" },
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    expect(
      safeParseRuntimeStudioOperatorView(view, {
        actions: [refresh],
        permission: "public",
      }),
    ).toMatchObject({
      success: true,
      data: { blocks: [{ blocks: [{ items: [] }] }] },
    });
    expect(
      safeParseRuntimeStudioOperatorView(view, {
        actions: [],
        permission: "admin",
      }),
    ).toMatchObject({ success: false });
  });
  it("validates supporting notice records individually without truncating their combined text", () => {
    const details = ["a".repeat(4000), "b".repeat(4000)];
    const notice = {
      type: "notice",
      title: "Needs attention",
      text: "Two recorded issues",
      details,
    };
    const parsed = safeParseRuntimeStudioOperatorView(
      { blocks: [notice] },
      { actions: [], permission: "trusted" },
    );
    expect(parsed).toMatchObject({
      success: true,
      data: { blocks: [{ details }] },
    });
    expect(
      safeParseRuntimeStudioOperatorView(
        { blocks: [{ ...notice, details: ["x".repeat(100_001)] }] },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({ success: false });
  });
  it("normalizes record roles without workspace-specific rendering instructions", () => {
    for (const presentation of [
      "standard",
      "editorial",
      "attention",
      "activity",
    ]) {
      const result = safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "list",
              id: "records",
              empty: "Empty",
              presentation,
              items: [],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      );
      expect(result).toMatchObject({
        success: true,
        data: { blocks: [{ presentation }] },
      });
    }
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "list",
              id: "records",
              empty: "Empty",
              presentation: "directory-sync",
              items: [],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({ success: false });
  });
  it("preserves provider-owned disclosures through validation and normalization", () => {
    const card = {
      type: "card",
      id: "details",
      label: "Repository details",
      presentation: "disclosure",
      blocks: [{ type: "notice", text: "Full diagnostics" }],
    };
    expect(
      safeParseRuntimeStudioOperatorView(
        { blocks: [card] },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            presentation: "disclosure",
            blocks: [{ text: "Full diagnostics" }],
          },
        ],
      },
    });
    expect(
      safeParseRuntimeStudioOperatorView(
        { blocks: [{ ...card, presentation: "plugin-specific" }] },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({ success: false });
  });
  it("normalizes one primary action and collection-owned compact table data", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        title: "People",
        primaryAction: {
          action: refresh,
          input: { id: "all" },
        },
        blocks: [
          {
            type: "table",
            id: "people",
            empty: "No people.",
            query: {
              controls: [
                {
                  key: "status",
                  label: "Status",
                  value: "active",
                  allLabel: "All statuses",
                  options: [
                    { value: "active", label: "Active", count: 2 },
                    { value: "suspended", label: "Suspended", count: 1 },
                  ],
                },
              ],
              pagination: {
                offset: 0,
                limit: 25,
                total: 3,
                label: "people",
              },
            },
            columns: [
              { key: "person", label: "Person" },
              { key: "role", label: "Role" },
            ],
            rows: [
              {
                id: "person-1",
                cells: { person: "Mira Reyes", role: "Admin" },
                compact: {
                  title: "Mira Reyes",
                  metadata: ["Admin", "Active", "2 passkeys"],
                  badges: [{ label: "this brain", tone: "neutral" }],
                  tone: "good",
                },
              },
            ],
          },
        ],
      },
      { actions: [refresh], permission: "trusted" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        title: "People",
        primaryAction: {
          actionId: "refresh",
          label: "Refresh",
          input: { id: "all" },
        },
        blocks: [
          {
            type: "table",
            query: {
              controls: [{ key: "status", value: "active" }],
              pagination: { offset: 0, limit: 25, total: 3, label: "people" },
            },
            rows: [
              {
                id: "person-1",
                compact: {
                  title: "Mira Reyes",
                  metadata: ["Admin", "Active", "2 passkeys"],
                  badges: [{ label: "this brain", tone: "neutral" }],
                  tone: "good",
                },
              },
            ],
          },
        ],
      },
    });
  });

  it("rejects ambiguous primary actions and malformed compact rows", () => {
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          primaryAction: [
            { action: refresh, input: { id: "first" } },
            { action: refresh, input: { id: "second" } },
          ],
          blocks: [],
        },
        { actions: [refresh], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [{ path: ["primaryAction"] }],
    });

    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "table",
              id: "people",
              empty: "No people.",
              columns: [{ key: "person", label: "Person" }],
              rows: [
                {
                  id: "person-1",
                  cells: { person: "Mira Reyes" },
                  compact: { title: "" },
                },
              ],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [{ path: ["blocks", 0, "rows", 0, "compact", "title"] }],
    });

    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "table",
              id: "people",
              empty: "No people.",
              query: {
                controls: [
                  { key: "status", label: "Status", options: [] },
                  { key: "status", label: "State", options: [] },
                ],
              },
              columns: [{ key: "person", label: "Person" }],
              rows: [],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [{ path: ["blocks", 0, "query", "controls", 1, "key"] }],
    });
  });
});

describe("workspace action forms and results", () => {
  const invite = defineWorkspaceAction({
    name: "invite",
    label: "Invite person",
    permission: "admin",
    input: z.object({
      idempotencyKey: z.string(),
      displayName: z.string(),
      deliveryToken: z.string(),
      role: z.enum(["admin", "trusted"]),
    }),
    output: z.object({
      status: z.string(),
      setupUrl: z.url().optional(),
    }),
  });

  it("normalizes bounded form fields and result presentation", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "action",
            action: invite,
            input: { idempotencyKey: "request-1" },
            form: {
              submitLabel: "Create invitation",
              fields: {
                displayName: { label: "Display name", control: "text" },
                deliveryToken: {
                  label: "Delivery token",
                  control: "text",
                  secret: true,
                },
                role: {
                  label: "Role",
                  control: "select",
                  options: [
                    { value: "admin", label: "Admin" },
                    { value: "trusted", label: "Trusted" },
                  ],
                },
              },
            },
            result: {
              title: "Invitation setup",
              fields: {
                status: { label: "Status" },
                setupUrl: {
                  label: "Single-use setup URL",
                  sensitive: true,
                  copyable: true,
                },
              },
            },
          },
        ],
      },
      { actions: [invite], permission: "admin" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            type: "action",
            input: { idempotencyKey: "request-1" },
            form: {
              submitLabel: "Create invitation",
              fields: [
                { name: "displayName", required: true, control: "text" },
                {
                  name: "deliveryToken",
                  required: true,
                  control: "text",
                  secret: true,
                },
                { name: "role", required: true, control: "select" },
              ],
            },
            result: {
              title: "Invitation setup",
              fields: [
                { name: "status", label: "Status" },
                {
                  name: "setupUrl",
                  sensitive: true,
                  copyable: true,
                },
              ],
            },
          },
        ],
      },
    });
  });

  it("lets a form require a field its schema leaves optional", () => {
    // A lifecycle step's action takes its record alone, so the value its
    // form asks for stays optional in the schema and the form requires it.
    const pass = defineWorkspaceAction({
      name: "pass",
      label: "Pass",
      permission: "admin",
      input: z.object({ reason: z.string().optional() }),
      output: z.object({ status: z.string() }),
    });
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "action",
            action: pass,
            form: {
              fields: {
                reason: { label: "Why", control: "textarea", required: true },
              },
            },
          },
        ],
      },
      { actions: [pass], permission: "admin" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            form: {
              fields: [{ name: "reason", required: true }],
            },
          },
        ],
      },
    });
  });

  it("normalizes disclosure presentation and selected-field labels", () => {
    const deliver = defineWorkspaceAction({
      name: "deliver",
      label: "Deliver invitation",
      permission: "admin",
      input: z.object({
        deliveryType: z.enum(["email", "discord"]),
        deliverySubject: z.string(),
      }),
      output: z.object({ status: z.string() }),
    });
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "action",
            action: deliver,
            form: {
              presentation: "disclosure",
              fields: {
                deliveryType: {
                  label: "Delivery channel",
                  control: "select",
                  options: [
                    { value: "email", label: "Email" },
                    { value: "discord", label: "Discord" },
                  ],
                },
                deliverySubject: {
                  label: "Delivery destination",
                  labelBy: {
                    field: "deliveryType",
                    values: [
                      { value: "email", label: "Email address" },
                      { value: "discord", label: "Discord user ID" },
                    ],
                  },
                  control: "text",
                },
              },
            },
          },
        ],
      },
      { actions: [deliver], permission: "admin" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            form: {
              presentation: "disclosure",
              fields: [
                { name: "deliveryType" },
                {
                  name: "deliverySubject",
                  labelBy: {
                    field: "deliveryType",
                    values: [
                      { value: "email", label: "Email address" },
                      { value: "discord", label: "Discord user ID" },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    });
  });

  it("rejects incomplete form and result declarations", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "action",
            action: invite,
            input: {
              idempotencyKey: "request-1",
              deliveryToken: "must-not-echo",
            },
            form: {
              fields: {
                deliveryToken: {
                  label: "Delivery token",
                  control: "text",
                  secret: true,
                },
                role: {
                  label: "Role",
                  control: "select",
                  options: [
                    { value: "admin", label: "Admin" },
                    { value: "trusted", label: "Trusted" },
                  ],
                },
              },
            },
            result: {
              title: "Invitation setup",
              fields: {
                setupUrl: {
                  label: "Single-use setup URL",
                  sensitive: true,
                },
              },
            },
          },
        ],
      },
      { actions: [invite], permission: "admin" },
    );

    expect(result).toMatchObject({
      success: false,
      issues: expect.arrayContaining([
        {
          path: ["blocks", 0, "form", "fields", "displayName"],
          message: expect.stringContaining("no form declaration"),
        },
        {
          path: ["blocks", 0, "input", "deliveryToken"],
          message: expect.stringContaining("cannot be pre-bound"),
        },
        {
          path: ["blocks", 0, "result", "fields", "status"],
          message: expect.stringContaining("no result declaration"),
        },
        {
          path: ["blocks", 0, "result", "fields", "setupUrl", "copyable"],
          message: expect.stringContaining("explicitly copyable"),
        },
      ]),
    });
  });
});

describe("operator tabs composition", () => {
  it("normalizes query-backed tabs with full workspace sections", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "tabs",
            id: "administration-tabs",
            label: "Administration sections",
            defaultTab: "people",
            queryKey: "tab",
            tabs: [
              {
                id: "people",
                label: "People",
                blocks: [
                  {
                    type: "card",
                    id: "anchor",
                    label: "Brain Anchor",
                    blocks: [
                      {
                        type: "key-values",
                        items: [{ label: "Name", value: "Mira" }],
                      },
                    ],
                  },
                ],
              },
              {
                id: "audit",
                label: "Audit",
                blocks: [
                  {
                    type: "detail",
                    id: "audit-detail",
                    queryKey: "selected",
                    empty: "Select an event.",
                    master: {
                      type: "table",
                      id: "audit-events",
                      empty: "No events.",
                      columns: [{ key: "event", label: "Event" }],
                      rows: [],
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
      { actions: [], permission: "admin" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            type: "tabs",
            queryKey: "tab",
            tabs: [
              { id: "people", blocks: [{ type: "card" }] },
              { id: "audit", blocks: [{ type: "detail" }] },
            ],
          },
        ],
      },
    });
  });
});

describe("operator detail composition", () => {
  const masterList = {
    type: "list" as const,
    id: "inbox-items",
    empty: "Nothing needs attention.",
    items: [
      {
        id: "mail-1",
        title: "Collaboration request",
        link: { detail: { itemId: "mail-1" } },
        // A master row reaches its detail through the same links array that
        // carries its other typed links.
        links: [
          { label: "Read original", target: { detail: { itemId: "mail-1" } } },
        ],
      },
      { id: "mail-2", title: "Invoice awaiting approval" },
    ],
  };

  function detailView(
    open: unknown,
    master: unknown = masterList,
  ): Record<string, unknown> {
    return {
      blocks: [
        {
          type: "detail",
          id: "inbox",
          queryKey: "selected",
          empty: "Select an item to read it.",
          master,
          ...(open === undefined ? {} : { open }),
        },
      ],
    };
  }

  it("carries the open item and its panels beside the master collection", () => {
    const result = safeParseRuntimeStudioOperatorView(
      detailView({
        forId: "mail-1",
        title: "Collaboration request",
        blocks: [
          { type: "text", id: "original", text: "The original message body." },
        ],
      }),
      { actions: [], permission: "trusted" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            type: "detail",
            id: "inbox",
            master: { type: "list", id: "inbox-items" },
            open: { forId: "mail-1", title: "Collaboration request" },
          },
        ],
      },
    });
  });

  it("opens an item beside a page of sections, but not beside another container", () => {
    const opened = {
      forId: "mail-1",
      title: "Collaboration request",
      blocks: [],
    };
    const section = {
      type: "card" as const,
      id: "now",
      label: "Act now",
      blocks: [masterList],
    };
    expect(
      safeParseRuntimeStudioOperatorView(
        detailView(opened, {
          type: "columns",
          id: "sections",
          primary: [section],
          aside: [{ type: "text", id: "facts", text: "Standing facts" }],
        }),
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            master: {
              type: "columns",
              primary: [{ id: "now", blocks: [{ id: "inbox-items" }] }],
              aside: [{ id: "facts" }],
            },
            open: { forId: "mail-1" },
          },
        ],
      },
    });
    expect(
      safeParseRuntimeStudioOperatorView(detailView(opened, section), {
        actions: [],
        permission: "trusted",
      }).success,
    ).toBe(false);
  });

  it("normalizes an author detail link into a host detail target", () => {
    const result = safeParseRuntimeStudioOperatorView(detailView(undefined), {
      actions: [],
      permission: "trusted",
    });

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            master: {
              items: [
                { id: "mail-1", link: { kind: "detail", itemId: "mail-1" } },
                { id: "mail-2" },
              ],
            },
          },
        ],
      },
    });
  });

  it("opens rows of a matrix master, so a board can show a card beside its columns", () => {
    const board = {
      type: "matrix",
      id: "board",
      columns: 2,
      cells: [
        {
          id: "open",
          label: "To do",
          empty: "Nothing waiting.",
          items: [
            {
              id: "card-1",
              title: "Book the venue",
              link: { detail: { itemId: "card-1" } },
            },
          ],
        },
        { id: "done", label: "Done", empty: "Nothing done.", items: [] },
      ],
    };
    const result = safeParseRuntimeStudioOperatorView(
      detailView(
        {
          forId: "card-1",
          title: "Book the venue",
          blocks: [{ type: "text", id: "card-text", text: "Venue for May." }],
        },
        board,
      ),
      { actions: [], permission: "trusted" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            type: "detail",
            master: {
              type: "matrix",
              cells: [
                {
                  id: "open",
                  items: [
                    {
                      id: "card-1",
                      link: { kind: "detail", itemId: "card-1" },
                    },
                  ],
                },
                { id: "done" },
              ],
            },
            open: { forId: "card-1", title: "Book the venue" },
          },
        ],
      },
    });
  });

  it("keeps the open detail when its row is outside the current page", () => {
    // Paging or filtering can move the selected row out of the master. Losing
    // the reading pane because the operator turned a page would be worse than
    // leaving the list unmarked.
    expect(
      safeParseRuntimeStudioOperatorView(
        detailView({ forId: "mail-404", title: "Off page", blocks: [] }),
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: true,
      data: { blocks: [{ open: { forId: "mail-404", title: "Off page" } }] },
    });
  });

  it("rejects a container nested inside an open detail", () => {
    const result = safeParseRuntimeStudioOperatorView(
      detailView({
        forId: "mail-1",
        title: "Collaboration request",
        blocks: [
          {
            type: "detail",
            id: "nested",
            queryKey: "nested-selected",
            empty: "No selection.",
            master: masterList,
          },
        ],
      }),
      { actions: [], permission: "trusted" },
    );

    expect(result.success).toBe(false);
  });

  it("rejects a detail link outside a detail master", () => {
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "list",
              id: "loose",
              empty: "No items.",
              items: [
                {
                  id: "loose-1",
                  title: "Loose item",
                  link: { detail: { itemId: "loose-1" } },
                },
              ],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      issues: [
        {
          path: ["blocks", 0, "items", 0, "link"],
          message: expect.stringContaining("detail"),
        },
      ],
    });
  });
});

describe("provider-authored trigger labels", () => {
  const row = (actionsLabel: unknown): Record<string, unknown> => ({
    id: "row",
    title: "Exact row",
    actionsLabel,
    actions: [
      { action: refresh, input: { id: "one" } },
      { action: refresh, input: { id: "two" }, disabled: true },
    ],
  });
  const source = (
    actionsLabel: unknown = "Exact options α",
    disclosureLabel: unknown = "Review failure α",
    presentation = "disclosure",
  ): Record<string, unknown> => ({
    blocks: [
      {
        type: "card",
        id: "warning",
        label: "Keep this heading",
        presentation,
        disclosureLabel,
        blocks: [
          {
            type: "list",
            id: "list",
            empty: "Empty",
            items: [row(actionsLabel)],
          },
          {
            type: "matrix",
            id: "matrix",
            cells: [
              {
                id: "cell",
                label: "Cell",
                empty: "Empty cell",
                items: [row(actionsLabel)],
              },
            ],
          },
        ],
      },
    ],
  });
  it("preserves exact labels, action inputs and disabled state through cards, lists and matrix cells", () => {
    const result = safeParseRuntimeStudioOperatorView(source(), {
      actions: [refresh],
      permission: "trusted",
    });
    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            label: "Keep this heading",
            disclosureLabel: "Review failure α",
            blocks: [
              {
                items: [
                  {
                    actionsLabel: "Exact options α",
                    actions: [
                      { input: { id: "one" } },
                      { input: { id: "two" }, disabled: true },
                    ],
                  },
                ],
              },
              { cells: [{ items: [{ actionsLabel: "Exact options α" }] }] },
            ],
          },
        ],
      },
    });
  });
  it("does not retain action-menu labels when permission removes every action", () => {
    const result = safeParseRuntimeStudioOperatorView(source(), {
      actions: [refresh],
      permission: "public",
    });
    expect(result.success).toBe(true);
    if (!result.success) throw Error("Expected admitted readout");
    expect(JSON.stringify(result.data)).not.toContain("Exact options α");
    expect(JSON.stringify(result.data)).toContain("Review failure α");
  });
  it("rejects empty, oversized and non-string labels and non-disclosure trigger metadata", () => {
    for (const label of ["", "x".repeat(10000), false, null]) {
      expect(
        safeParseRuntimeStudioOperatorView(source(label), {
          actions: [refresh],
          permission: "trusted",
        }).success,
      ).toBe(false);
      expect(
        safeParseRuntimeStudioOperatorView(source("Options", label), {
          actions: [refresh],
          permission: "trusted",
        }).success,
      ).toBe(false);
    }
    expect(
      safeParseRuntimeStudioOperatorView(
        source("Options", "Review", "section"),
        { actions: [refresh], permission: "trusted" },
      ).success,
    ).toBe(false);
  });
});

describe("query links", () => {
  // A link that changes the workspace's own query, such as "Show all" or the
  // next record of a walk: the URL stays the source of truth.
  it("normalizes an author query link into a host query target, wherever links go", () => {
    const query = { triage: "fund-1", show: null };
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "columns",
            id: "body",
            primary: [
              {
                type: "card",
                id: "next",
                label: "Next steps",
                blocks: [
                  {
                    type: "links",
                    id: "more",
                    items: [{ label: "Show all", target: { query } }],
                  },
                  {
                    type: "list",
                    id: "rows",
                    empty: "None.",
                    items: [
                      {
                        id: "row",
                        title: "Row",
                        link: { query },
                        links: [{ label: "Walk", target: { query } }],
                      },
                    ],
                  },
                ],
              },
            ],
            aside: [],
          },
        ],
      },
      { actions: [], permission: "trusted" },
    );
    const target = { kind: "query", query };
    expect(result).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            primary: [
              {
                blocks: [
                  { items: [{ label: "Show all", target }] },
                  {
                    items: [
                      { link: target, links: [{ label: "Walk", target }] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    });
  });

  it("rejects a query link that changes nothing, or names a key or value out of bounds", () => {
    for (const query of [
      {},
      { "": "x" },
      { triage: "x".repeat(401) },
      { triage: 3 },
    ]) {
      expect(
        safeParseRuntimeStudioOperatorView(
          {
            blocks: [
              {
                type: "links",
                id: "more",
                items: [{ label: "Go", target: { query } }],
              },
            ],
          },
          { actions: [], permission: "trusted" },
        ).success,
      ).toBe(false);
    }
  });
});

describe("leading row actions", () => {
  const view = (leadActions: unknown, actions: unknown[]): unknown => ({
    blocks: [
      {
        type: "list",
        id: "rows",
        empty: "None.",
        items: [
          {
            id: "row",
            title: "Row",
            actionsLabel: "More",
            leadActions,
            actions,
          },
        ],
      },
    ],
  });
  const two = [
    { action: refresh, input: { id: "one" } },
    { action: refresh, input: { id: "two" } },
  ];

  it("keeps how many of a row's actions lead as buttons before its menu", () => {
    expect(
      safeParseRuntimeStudioOperatorView(view(1, two), {
        actions: [refresh],
        permission: "trusted",
      }),
    ).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            items: [
              {
                leadActions: 1,
                actionsLabel: "More",
                actions: two.map(() => ({})),
              },
            ],
          },
        ],
      },
    });
  });

  it("drops the count with the actions when permission removes every one", () => {
    const result = safeParseRuntimeStudioOperatorView(view(1, two), {
      actions: [refresh],
      permission: "public",
    });
    expect(result.success).toBe(true);
    expect(JSON.stringify(result)).not.toContain("leadActions");
  });

  it("rejects a count that is not a small whole number", () => {
    for (const leadActions of [0, -1, 1.5, 4, "1"]) {
      expect(
        safeParseRuntimeStudioOperatorView(view(leadActions, two), {
          actions: [refresh],
          permission: "trusted",
        }).success,
      ).toBe(false);
    }
  });
});

describe("operator columns composition", () => {
  it("normalizes a top-level card from the public view-block union", () => {
    expect(
      safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "card",
              id: "standing-facts",
              label: "Standing facts",
              blocks: [
                {
                  type: "key-values",
                  id: "facts",
                  items: [{ label: "State", value: "ready" }],
                },
              ],
            },
          ],
        },
        { actions: [], permission: "trusted" },
      ),
    ).toMatchObject({
      success: true,
      data: {
        blocks: [
          {
            type: "card",
            id: "standing-facts",
            blocks: [{ type: "key-values", id: "facts" }],
          },
        ],
      },
    });
  });

  it("normalizes a primary/aside split into typed regions", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        kicker: "Durability operations",
        title: "Content sync",
        blocks: [
          {
            type: "columns",
            id: "sync-body",
            primary: [
              { type: "list", id: "runs", empty: "No runs.", items: [] },
            ],
            aside: [
              {
                type: "card",
                id: "automation",
                label: "Automation",
                blocks: [
                  {
                    type: "key-values",
                    id: "automation-kv",
                    items: [{ label: "File watcher", value: "On" }],
                  },
                ],
              },
            ],
          },
        ],
      },
      { actions: [], permission: "trusted" },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        kicker: "Durability operations",
        blocks: [
          {
            type: "columns",
            primary: [{ type: "list", id: "runs" }],
            aside: [{ type: "card", id: "automation", label: "Automation" }],
          },
        ],
      },
    });
  });

  it("rejects a container nested inside a column region", () => {
    const result = safeParseRuntimeStudioOperatorView(
      {
        blocks: [
          {
            type: "columns",
            id: "outer",
            primary: [{ type: "columns", id: "inner", primary: [], aside: [] }],
            aside: [],
          },
        ],
      },
      { actions: [], permission: "trusted" },
    );
    expect(result.success).toBe(false);
  });
});

describe("lifecycle workspace registration", () => {
  const publicationActions = (
    ["queue", "remove", "retry", "reorder", "publish"] as const
  ).map((name) =>
    defineWorkspaceAction({
      name,
      label: name,
      permission: "trusted",
      input: z.object({ entityType: z.string(), entityId: z.string() }),
      output: z.object({ success: z.literal(true) }),
    }),
  );
  const publishing = defineStudioWorkspace({
    id: "publishing",
    label: "Publishing",
    permission: "trusted",
    section: "publish",
    lifecycle: {
      initial: "draft",
      states: [
        { id: "draft", label: "Draft" },
        { id: "queued", label: "Queued" },
        { id: "published", label: "Published" },
      ],
      steps: [
        {
          action: "queue",
          label: "Add to queue",
          from: ["draft"],
          to: "queued",
        },
        {
          action: "publish",
          label: "Publish now",
          from: ["draft", "queued"],
          to: "published",
        },
      ],
    },
    entityCatalog: defineEntityCatalog({
      id: "publishable",
      label: "Publishable",
    }),
    data: z.object({}),
    actions: publicationActions,
    view: () => ({ blocks: [] }),
  });

  it("tells the host its entity types' lifecycle, and refuses a step their state does not allow", async () => {
    const definition = defineServicePlugin(
      {
        id: "publishing-operator",
        config: z.object({}),
      },
      {
        studioWorkspaces: (context) => [
          workspace.bind(context, {
            actions: [
              refresh.bind(context, ({ input }) => ({ refreshed: input.id })),
            ],
            load: () => ({ count: 0 }),
          }),
          publishing.bind(context, {
            actions: publicationActions.map((action) =>
              action.bind(context, () => ({ success: true as const })),
            ),
            load: () => ({}),
            listEntityTypes: () => ["post"],
          }),
        ],
      },
    );
    const shell = createMockShell({
      logger: createSilentLogger("publication-studio-runtime"),
    });
    const { registered: registrations } = recordStudioWorkspaces(shell);

    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();

    const byLocalId = (localId: string): StudioWorkspaceRegistration => {
      const found = registrations.find((registration) =>
        registration.id.endsWith(`:${localId}`),
      );
      if (!found) throw new Error(`${localId} was not registered`);
      return found;
    };
    expect(
      byLocalId("publishing").lifecycle?.states.map((state) => state.id),
    ).toEqual(["draft", "queued", "published"]);
    expect(byLocalId("publishing").lifecycle?.field).toBe("status");
    expect(byLocalId("library")).not.toHaveProperty("lifecycle");

    await shell.getEntityService().createEntity({
      entity: {
        id: "queued-post",
        entityType: "post",
        content: "",
        metadata: { status: "queued" },
        visibility: "public",
      },
    });
    const act = byLocalId("publishing").actionHandler;
    const target = { entityType: "post", entityId: "queued-post" };
    expect(
      await act?.({ actionId: "queue", input: target }, actor("trusted")).catch(
        (error: unknown) => error,
      ),
    ).toMatchObject({
      code: "conflict",
      publicMessage: "Add to queue isn't possible while it's queued",
    });
    expect(
      await act?.({ actionId: "reorder", input: target }, actor("trusted")),
    ).toEqual({ success: true });
    expect(
      await act?.(
        { actionId: "queue", input: { entityType: "post", entityId: "gone" } },
        actor("trusted"),
      ).catch((error: unknown) => error),
    ).toMatchObject({
      code: "not_found",
      publicMessage: "This entry no longer exists",
    });
    // A workspace names the Studio section it belongs to.
    expect(byLocalId("publishing").section).toBe("publish");
    expect(byLocalId("library")).not.toHaveProperty("section");
    await plugin.shutdown?.();
  });

  it("binds a lifecycle to the one entity type it names, and carries a fixed confirmation to Studio", async () => {
    const boardActions = [
      defineWorkspaceAction({
        name: "start",
        label: "Start",
        permission: "trusted",
        input: z.object({ entityType: z.string(), entityId: z.string() }),
        output: z.object({ success: z.literal(true) }),
      }),
      defineWorkspaceAction({
        name: "drop",
        label: "Drop",
        permission: "trusted",
        destructive: true,
        confirmation: { kind: "static", message: "Drop this card?" },
        input: z.object({ entityType: z.string(), entityId: z.string() }),
        output: z.object({ success: z.literal(true) }),
      }),
    ];
    const board = defineStudioWorkspace({
      id: "board",
      label: "Board",
      permission: "trusted",
      lifecycle: {
        entityType: "action-item",
        initial: "open",
        states: [
          { id: "open", label: "To do" },
          { id: "doing", label: "Doing" },
          { id: "dropped", label: "Dropped", aside: true },
        ],
        steps: [
          { action: "start", label: "Start", from: ["open"], to: "doing" },
          {
            action: "drop",
            label: "Drop",
            from: ["open", "doing"],
            to: "dropped",
          },
        ],
      },
      entityCatalog: defineEntityCatalog({ id: "cards", label: "Cards" }),
      data: z.object({}),
      actions: boardActions,
      view: () => ({ blocks: [] }),
    });
    const definition = defineServicePlugin(
      { id: "board-operator", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          board.bind(context, {
            actions: boardActions.map((action) =>
              action.bind(context, () => ({ success: true as const })),
            ),
            load: () => ({}),
            // The board links every type; its lifecycle governs one.
            listEntityTypes: () => ["action-item", "post"],
          }),
        ],
      },
    );
    const shell = createMockShell({
      logger: createSilentLogger("board-studio-runtime"),
    });
    const { registered: registrations } = recordStudioWorkspaces(shell);
    const plugin = instantiate(definition);
    await plugin.register(shell);
    await plugin.finalizeRegistration?.();
    const registration = registrations.find((candidate) =>
      candidate.id.endsWith(":board"),
    );
    expect(registration?.lifecycle?.entityType).toBe("action-item");
    expect(
      registration?.lifecycle?.steps.map((step) => [step.action, step.asks]),
    ).toEqual([
      ["start", undefined],
      ["drop", "Drop this card?"],
    ]);

    await shell.getEntityService().createEntity({
      entity: {
        id: "a-post",
        entityType: "post",
        content: "",
        metadata: { status: "open" },
        visibility: "public",
      },
    });
    expect(
      await registration
        ?.actionHandler?.(
          {
            actionId: "start",
            input: { entityType: "post", entityId: "a-post" },
          },
          actor("trusted"),
        )
        .catch((error: unknown) => error),
    ).toMatchObject({
      code: "invalid_input",
      publicMessage: "This step is not for this kind of entry",
    });
    await plugin.shutdown?.();
  });
});

describe("badges placed in a row's copy", () => {
  const view = (badgePlacement: unknown): unknown => ({
    blocks: [
      {
        type: "list",
        id: "rows",
        empty: "None.",
        items: [
          {
            id: "row",
            title: "Row",
            badges: [
              { label: "deadline 30 Nov · 12 days late", tone: "error" },
            ],
            badgePlacement,
          },
        ],
      },
    ],
  });

  it("keeps a row's badges under its copy when the row asks for it", () => {
    expect(
      safeParseRuntimeStudioOperatorView(view("copy"), {
        actions: [],
        permission: "trusted",
      }),
    ).toMatchObject({
      success: true,
      data: { blocks: [{ items: [{ badgePlacement: "copy" }] }] },
    });
  });

  it("rejects a placement it does not know", () => {
    expect(
      safeParseRuntimeStudioOperatorView(view("aside"), {
        actions: [],
        permission: "trusted",
      }).success,
    ).toBe(false);
  });
});
