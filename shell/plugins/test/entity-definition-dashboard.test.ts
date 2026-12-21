import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  dashboardWidgetRegisterContract,
  dashboardWidgetUnregisterContract,
} from "../src/contracts/dashboard-widget-contracts";
import type { DashboardWidgetRegistration } from "../src/base/dashboard-namespace";
import { createPluginHarness } from "../src/test/harness";
import { SYSTEM_CHANNELS } from "../src/system-channels";
import {
  defineDashboardWidget,
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  withUnpublishedDashboardReads,
  type AnyEntityDefinition,
} from "../src";

type Harness = ReturnType<typeof createPluginHarness>;

function isRegistration(value: unknown): value is DashboardWidgetRegistration {
  return (
    typeof value === "object" &&
    value !== null &&
    "dataProvider" in value &&
    typeof value.dataProvider === "function"
  );
}

const note = defineEntity({
  type: "note",
  purpose: "A note the dashboard counts.",
  metadata: z.object({ title: z.string() }),
});

const noteWidget = defineDashboardWidget({
  id: "note-count",
  title: "Notes",
  group: "knowledge",
  placement: "secondary",
  permission: "trusted",
  data: z.object({ notes: z.number().int().nonnegative() }),
  digest: ({ data }) => ({
    items: [{ label: "Notes", value: String(data.notes) }],
  }),
  view: ({ data }) => ({
    blocks: [{ type: "stats", items: [{ label: "Notes", value: data.notes }] }],
  }),
});

const counter = defineEntity({
  type: "note-counter",
  purpose: "Counts notes on the dashboard.",
  metadata: z.object({}),
  dashboardWidgets: (context) => [
    noteWidget.bind(context, async ({ entities, signal }) => {
      signal.throwIfAborted();
      return { notes: (await entities.list(note)).length };
    }),
  ],
});

async function install(entities: readonly AnyEntityDefinition[]): Promise<{
  harness: Harness;
  registered: DashboardWidgetRegistration[];
  unregistered: unknown[];
}> {
  const plugins = instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "notes", entities }),
    {},
    { name: "@fixture/notes", version: "0.1.0" },
  );
  const harness = createPluginHarness({
    logger: createSilentLogger("entity-dashboard"),
  });
  const registered: DashboardWidgetRegistration[] = [];
  const unregistered: unknown[] = [];
  const bus = harness.getMockShell().getMessageBus();
  bus.subscribe(dashboardWidgetRegisterContract.name, async (message) => {
    if (isRegistration(message.payload)) registered.push(message.payload);
    return { success: true };
  });
  bus.subscribe(dashboardWidgetUnregisterContract.name, async (message) => {
    unregistered.push(message.payload);
    return { success: true };
  });
  for (const plugin of plugins) await harness.installPlugin(plugin);
  await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {});
  for (const [id, visibility] of [
    ["open", "public"],
    ["private", "restricted"],
  ] as const) {
    await harness.getEntityService().createEntity({
      entity: {
        id,
        entityType: "note",
        content: "",
        metadata: { title: id },
        visibility,
      },
    });
  }
  return { harness, registered, unregistered };
}

describe("declared dashboard widgets", () => {
  it("registers each bound widget once plugins are registered", async () => {
    const { harness, registered } = await install([note, counter]);
    try {
      expect(
        registered.map(({ id, title, section, visibility }) => ({
          id,
          title,
          section,
          visibility,
        })),
      ).toEqual([
        {
          id: "note-count",
          title: "Notes",
          section: "secondary",
          visibility: "trusted",
        },
      ]);
    } finally {
      await harness.reset();
    }
  });

  it("loads at the caller's visibility", async () => {
    const { harness, registered } = await install([note, counter]);
    try {
      const [widget] = registered;
      if (!widget) throw new Error("No widget registered");
      const load = (
        permission: "admin" | "trusted",
      ): ReturnType<DashboardWidgetRegistration["dataProvider"]> =>
        widget.dataProvider({
          caller: {
            actor: { id: "operator" },
            ref: { kind: "user", userId: "operator" },
            permission,
            isAnchor: false,
          },
          signal: new AbortController().signal,
        });
      expect(await load("admin")).toMatchObject({
        digest: { items: [{ label: "Notes", value: "2" }] },
      });
      expect(await load("trusted")).toMatchObject({
        digest: { items: [{ label: "Notes", value: "1" }] },
      });
    } finally {
      await harness.reset();
    }
  });

  it("lets a marked type's widget read its own unpublished public records, and only its own", async () => {
    const draft = defineEntity({
      type: "draft",
      purpose: "A draft another type holds.",
      metadata: z.object({ title: z.string(), status: z.string() }),
    });
    const demandWidget = defineDashboardWidget({
      id: "demands",
      title: "Demands",
      group: "knowledge",
      placement: "secondary",
      permission: "public",
      data: z.object({ titles: z.array(z.string()) }),
      digest: ({ data }) => ({
        items: [{ label: "Seen", value: data.titles.join(", ") }],
      }),
      view: ({ data }) => ({
        blocks: [
          {
            type: "stats",
            items: [{ label: "Seen", value: data.titles.length }],
          },
        ],
      }),
    });
    // The record shape the widget reads its own type by.
    const demandRecord = defineEntity({
      type: "demand",
      purpose: "A demand with no publish lifecycle.",
      metadata: z.object({ title: z.string(), status: z.string() }),
    });
    const demand = withUnpublishedDashboardReads(
      defineEntity({
        type: "demand",
        purpose: "A demand with no publish lifecycle.",
        metadata: z.object({ title: z.string(), status: z.string() }),
        dashboardWidgets: (context) => [
          demandWidget.bind(context, async ({ entities }) => ({
            titles: [
              ...(await entities.list(demandRecord)),
              ...(await entities.list(draft)),
            ].map((entry) => entry.metadata.title),
          })),
        ],
      }),
    );
    const { harness, registered } = await install([draft, demand]);
    try {
      for (const [id, entityType, visibility] of [
        ["open-demand", "demand", "public"],
        ["private-demand", "demand", "restricted"],
        ["open-draft", "draft", "public"],
      ] as const) {
        await harness.getEntityService().createEntity({
          entity: {
            id,
            entityType,
            content: "",
            metadata: { title: id, status: "new" },
            visibility,
          },
        });
      }
      const widget = registered.find(({ id }) => id === "demands");
      if (!widget) throw new Error("No widget registered");
      const anonymous = await widget.dataProvider({
        caller: null,
        signal: new AbortController().signal,
      });
      expect(anonymous).toMatchObject({
        digest: { items: [{ label: "Seen", value: "open-demand" }] },
      });
    } finally {
      await harness.reset();
    }
  });

  it("loads for a viewer nobody signed in only what the production site publishes", async () => {
    const story = defineEntity({
      type: "story",
      purpose: "A story the public dashboard lists.",
      metadata: z.object({ title: z.string(), status: z.string() }),
    });
    const storyWidget = defineDashboardWidget({
      id: "stories",
      title: "Stories",
      group: "knowledge",
      placement: "secondary",
      permission: "public",
      data: z.object({ titles: z.array(z.string()), count: z.number() }),
      digest: ({ data }) => ({
        items: [{ label: "Stories", value: data.titles.join(", ") }],
      }),
      view: ({ data }) => ({
        blocks: [
          { type: "stats", items: [{ label: "Stories", value: data.count }] },
        ],
      }),
    });
    const lister = defineEntity({
      type: "story-lister",
      purpose: "Lists stories on the dashboard.",
      metadata: z.object({}),
      dashboardWidgets: (context) => [
        storyWidget.bind(context, async ({ entities }) => ({
          titles: (await entities.list(story)).map(
            (entry) => entry.metadata.title,
          ),
          count: await entities.count(story),
        })),
      ],
    });
    const { harness, registered } = await install([story, lister]);
    try {
      for (const status of ["published", "draft"]) {
        await harness.getEntityService().createEntity({
          entity: {
            id: status,
            entityType: "story",
            content: "",
            metadata: { title: `A ${status} story`, status },
            visibility: "public",
          },
        });
      }
      const [widget] = registered;
      if (!widget) throw new Error("No widget registered");
      const anonymous = await widget.dataProvider({
        caller: null,
        signal: new AbortController().signal,
      });
      expect(JSON.stringify(anonymous)).not.toContain("A draft story");
      expect(anonymous).toMatchObject({
        digest: { items: [{ label: "Stories", value: "A published story" }] },
        view: { blocks: [{ items: [{ label: "Stories", value: 1 }] }] },
      });
      // A signed-in operator still sees the draft.
      const operator = await widget.dataProvider({
        caller: {
          actor: { id: "operator" },
          ref: { kind: "user", userId: "operator" },
          permission: "admin",
          isAnchor: false,
        },
        signal: new AbortController().signal,
      });
      expect(JSON.stringify(operator)).toContain("A draft story");
    } finally {
      await harness.reset();
    }
  });

  it("refuses a widget that was not bound by a definition", async () => {
    const outcome = await install([
      defineEntity({
        type: "fake-widget",
        purpose: "Returns a lookalike.",
        metadata: z.object({}),
        dashboardWidgets: () => [
          {
            kind: "rizom-dashboard-widget-binding",
            definition: { id: "lookalike" },
          },
        ],
      }),
    ]).catch((error: unknown) => error);
    expect(String(outcome)).toContain(
      'dashboard widget "lookalike" is not bound',
    );
  });

  it("unregisters its widgets on shutdown", async () => {
    const { harness, unregistered } = await install([note, counter]);
    await harness.reset();
    expect(unregistered).toContainEqual(
      expect.objectContaining({ widgetId: "note-count" }),
    );
  });
});
