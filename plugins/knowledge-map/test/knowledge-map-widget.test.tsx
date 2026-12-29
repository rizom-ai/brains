import { describe, expect, it } from "bun:test";
import type { JSX } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  SYSTEM_CHANNELS,
  type DashboardWidgetRegistration,
} from "@brains/plugins";
import {
  createMockShell,
  createServicePluginContext,
} from "@brains/plugins/test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { topicSourceTypesContract } from "@brains/contracts";
import knowledgeMapPackage, { KNOWLEDGE_MAP_WIDGET_ID } from "../src";

/**
 * The knowledge map installed as the canonical brain installs it, beside
 * topics answering which types it is drawn from (every type but topics'
 * own), and announced once every plugin has registered.
 */
async function installMap(
  shell: ReturnType<typeof createMockShell>,
): Promise<void> {
  createServicePluginContext(shell, "topics").messaging.answer(
    topicSourceTypesContract,
    async () => ({
      types: shell
        .getEntityService()
        .getEntityTypes()
        .filter((type) => type !== "topic"),
    }),
  );
  const [plugin] = instantiatePluginPackageDefinition(
    knowledgeMapPackage,
    {},
    { name: "@brains/knowledge-map", version: "0.0.0-test" },
    { pluginId: "knowledge-map" },
  );
  if (!plugin) throw new Error("The knowledge map installs no plugin");
  await plugin.register(shell);
  await shell.getMessageBus().send({
    type: SYSTEM_CHANNELS.pluginsRegistered,
    payload: {},
    sender: "shell",
  });
}
import { z } from "@brains/utils/zod";

/**
 * The shell carries a widget's renderer as `unknown` on purpose, so the
 * dashboard can own the render contract. Checking the value is a function is
 * the same check the dashboard makes on receipt; asserting the signature
 * instead would keep passing after the widget stopped supplying a component.
 */
const widgetComponentSchema = z.custom<
  (props: { data: unknown }) => JSX.Element
>((value) => typeof value === "function", {
  message: "widget renderer component must be a function",
});

const widgetDataSchema = z.looseObject({ source: z.unknown() });

describe("the knowledge map's Dashboard widget", () => {
  it("registers one normalized semantic projection once plugins are ready", async () => {
    const shell = createMockShell();
    Object.assign(shell.getEntityService(), {
      nearestToEntity: async () => [
        { entityType: "post", entityId: "play-essay" },
      ],
      projectSemanticSpace: async () => ({
        points: [
          {
            entityId: "future-of-work",
            entityType: "topic",
            coordinates: [0, 0],
            distanceToOrigin: 0.2,
          },
          {
            entityId: "play-essay",
            entityType: "post",
            coordinates: [1, 0.5],
            distanceToOrigin: 0.25,
          },
        ],
      }),
    });
    shell.addEntities([
      {
        id: "future-of-work",
        entityType: "topic",
        content: "# Future of Work\n\nnotes",
        contentHash: "topic-hash",
        visibility: "public",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
      {
        id: "play-essay",
        entityType: "post",
        content: "# The Future of Work is Play\n\nbody",
        contentHash: "post-hash",
        visibility: "public",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
    ]);
    let registration: DashboardWidgetRegistration | undefined;
    shell
      .getMessageBus()
      .subscribe<DashboardWidgetRegistration>(
        "dashboard:register-widget",
        (message) => {
          registration = message.payload;
          return { success: true };
        },
      );
    await installMap(shell);

    expect(registration).toMatchObject({
      id: KNOWLEDGE_MAP_WIDGET_ID,
      title: "Knowledge Map",
      group: "knowledge",
      section: "primary",
      rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
    });
    if (!registration) throw new Error("Knowledge Map was not registered");
    const data = await registration.dataProvider({
      caller: null,
      signal: new AbortController().signal,
    });
    expect(data).toMatchObject({
      view: {
        blocks: [
          {
            type: "spatial",
            layout: "cartesian",
            points: [
              {
                id: "post:play-essay",
                label: "The Future of Work is Play",
                category: "published",
              },
            ],
            zones: [
              {
                id: "topic:future-of-work",
                label: "Future of Work",
                memberIds: [],
              },
            ],
          },
        ],
      },
      digest: {
        items: [
          { label: "Entities", value: "2" },
          { label: "Topics", value: "1" },
        ],
      },
    });
  });

  it("keeps every view id within the identifier limit, however long the entity id", async () => {
    const longId = `die-philosophie-im-tragischen-zeitalter-der-griechen:00001-erster-theil:${"x".repeat(120)}`;
    const shell = createMockShell();
    Object.assign(shell.getEntityService(), {
      nearestToEntity: async () => [
        { entityType: "book-section", entityId: longId },
      ],
      projectSemanticSpace: async () => ({
        points: [
          {
            entityId: "will-to-power",
            entityType: "topic",
            coordinates: [0, 0],
            distanceToOrigin: 0.2,
          },
          {
            entityId: longId,
            entityType: "book-section",
            coordinates: [0.01, 0.01],
            distanceToOrigin: 0.2,
          },
        ],
      }),
    });
    shell.addEntities([
      {
        id: "will-to-power",
        entityType: "topic",
        content: "# Will to Power",
        contentHash: "t",
        visibility: "public",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
    ]);
    let registration: DashboardWidgetRegistration | undefined;
    shell
      .getMessageBus()
      .subscribe<DashboardWidgetRegistration>(
        "dashboard:register-widget",
        (message) => {
          registration = message.payload;
          return { success: true };
        },
      );
    await installMap(shell);
    if (!registration) throw new Error("Knowledge Map was not registered");

    const data = await registration.dataProvider({
      caller: null,
      signal: new AbortController().signal,
    });
    const block = z
      .object({
        view: z.object({
          blocks: z.array(
            z.object({
              points: z.array(z.object({ id: z.string() })),
              zones: z.array(
                z.object({ id: z.string(), memberIds: z.array(z.string()) }),
              ),
              relationships: z.array(
                z.object({ sourceId: z.string(), targetId: z.string() }),
              ),
            }),
          ),
        }),
      })
      .parse(data).view.blocks[0];
    if (!block) throw new Error("no spatial block");
    const [point] = block.points;
    expect(point?.id.startsWith("book-section:")).toBe(true);
    const ids = [
      ...block.points.map(({ id }) => id),
      ...block.zones.flatMap(({ id, memberIds }) => [id, ...memberIds]),
      ...block.relationships.flatMap(({ sourceId, targetId }) => [
        sourceId,
        targetId,
      ]),
    ];
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(120);
  });

  it("carries the cartographic renderer so the dashboard draws the real map", async () => {
    const shell = createMockShell();
    Object.assign(shell.getEntityService(), {
      nearestToEntity: async () => [
        { entityType: "post", entityId: "play-essay" },
      ],
      projectSemanticSpace: async () => ({
        points: [
          {
            entityId: "future-of-work",
            entityType: "topic",
            coordinates: [0, 0],
            distanceToOrigin: 0.2,
          },
        ],
      }),
    });
    shell.addEntities([
      {
        id: "future-of-work",
        entityType: "topic",
        content: "# Future of Work\n\nnotes",
        contentHash: "topic-hash",
        visibility: "public",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
    ]);
    let registration: DashboardWidgetRegistration | undefined;
    shell
      .getMessageBus()
      .subscribe<DashboardWidgetRegistration>(
        "dashboard:register-widget",
        (message) => {
          registration = message.payload;
          return { success: true };
        },
      );
    await installMap(shell);

    if (!registration) throw new Error("Knowledge Map was not registered");
    const renderer = registration.renderer;
    if (!renderer) throw new Error("Knowledge Map carried no renderer");
    expect(typeof renderer.component).toBe("function");
    expect(renderer.clientStyles).toContain(".kmap");

    const data = widgetDataSchema.parse(
      await registration.dataProvider({
        caller: null,
        signal: new AbortController().signal,
      }),
    );
    // A self-drawing widget carries its own data beside the semantic view.
    expect(data.source).toMatchObject({
      zones: [{ id: "future-of-work", name: "Future of Work" }],
    });

    const Component = widgetComponentSchema.parse(renderer.component);
    const html = render(<Component data={data.source} />);
    // The bespoke SVG field, not the generic spatial block renderer.
    expect(html).toContain("kmap-field--dashboard");
    expect(html).toContain("<svg");
    expect(html).not.toContain("operator-spatial");
  });

  it("maps no unpublished record for a viewer nobody signed in", async () => {
    const shell = createMockShell();
    const at = new Date(0).toISOString();
    const records = [
      { id: "future-of-work", entityType: "topic", status: undefined },
      { id: "play-essay", entityType: "post", status: "published" },
      { id: "secret-draft", entityType: "post", status: "draft" },
    ];
    shell.addEntities(
      records.map(({ id, entityType, status }) => ({
        id,
        entityType,
        content: `# Title of ${id}\n\nbody`,
        contentHash: id,
        visibility: "public" as const,
        metadata: status ? { status } : {},
        created: at,
        updated: at,
      })),
    );
    // The store's projection holds to the publish gate when asked to.
    Object.assign(shell.getEntityService(), {
      nearestToEntity: async () => [],
      projectSemanticSpace: async (request: { publishedOnly?: boolean }) => ({
        points: records
          .filter(
            ({ status }) =>
              request.publishedOnly !== true || status !== "draft",
          )
          .map(({ id, entityType }, index) => ({
            entityId: id,
            entityType,
            coordinates: [index, index],
            distanceToOrigin: 0.2,
          })),
      }),
    });
    let registration: DashboardWidgetRegistration | undefined;
    shell
      .getMessageBus()
      .subscribe<DashboardWidgetRegistration>(
        "dashboard:register-widget",
        (message) => {
          registration = message.payload;
          return { success: true };
        },
      );
    await installMap(shell);
    if (!registration) throw new Error("Knowledge Map was not registered");
    const load = async (
      caller: Parameters<
        DashboardWidgetRegistration["dataProvider"]
      >[0]["caller"],
    ): Promise<string> =>
      JSON.stringify(
        await registration?.dataProvider({
          caller,
          signal: new AbortController().signal,
        }),
      );

    const anonymous = await load(null);
    expect(anonymous).toContain("Title of play-essay");
    expect(anonymous).not.toContain("secret-draft");
    expect(anonymous).not.toContain("secret draft");
    // The owner's map still holds the draft.
    expect(
      await load({
        actor: { id: "owner" },
        ref: { kind: "user", userId: "owner" },
        permission: "admin",
        isAnchor: true,
      }),
    ).toContain("Title of secret-draft");
  });
});
