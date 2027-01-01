import { afterEach, describe, expect, it } from "bun:test";
import {
  SYSTEM_CHANNELS,
  type DashboardWidgetRegistration,
  type Plugin,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { agentDiscoveryPlugins, installAll } from "./agent-discovery-plugins";
import { createTestAgent } from "./fixtures/agent";

const harnesses: ReturnType<typeof createPluginHarness<Plugin>>[] = [];

afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

const skill = (
  name: string,
  tags: string[],
): { name: string; description: string; tags: string[] } => ({
  name,
  description: "Answers questions.",
  tags,
});

/** What a visitor is served of a network widget, with these contacts. */
async function served(
  contacts: ReturnType<typeof createTestAgent>[],
): Promise<(id: string) => Promise<unknown>> {
  const harness = createPluginHarness<Plugin>({});
  harnesses.push(harness);
  const widgets = new Map<string, DashboardWidgetRegistration>();
  harness.subscribe<DashboardWidgetRegistration>(
    "dashboard:register-widget",
    async (message) => {
      widgets.set(message.payload.id, message.payload);
      return { success: true };
    },
  );
  await installAll(harness, agentDiscoveryPlugins());
  for (const entity of contacts) {
    await harness.getEntityService().createEntity({ entity });
  }
  Object.assign(harness.getEntityService(), {
    projectSemanticSpace: async () => ({
      origin: { kind: "centroid" },
      points: contacts.map((entity, index) => ({
        entityId: entity.id,
        entityType: "agent",
        coordinates: [0.1 * (index + 1), 0.1],
        distanceToOrigin: 0.1,
      })),
      neighbors: [],
      distanceRange: { min: 0, max: 1 },
    }),
  });
  await harness.sendMessage(
    SYSTEM_CHANNELS.pluginsRegistered,
    {},
    "shell",
    true,
  );
  return async (id) => {
    const widget = widgets.get(id);
    if (!widget) throw new Error(`${id} was not registered`);
    return widget.dataProvider({
      caller: null,
      signal: new AbortController().signal,
    });
  };
}

const networkSchema = z.object({
  view: z.object({
    blocks: z.tuple([
      z.object({
        tabs: z.array(
          z.object({
            id: z.string(),
            count: z.number(),
            blocks: z.array(
              z.looseObject({
                type: z.string(),
                text: z.string().optional(),
                items: z
                  .array(
                    z.object({
                      title: z.string(),
                      tags: z.array(z.string()).optional(),
                    }),
                  )
                  .optional(),
              }),
            ),
          }),
        ),
      }),
    ]),
  }),
});
const mapSchema = z.object({
  view: z.object({
    blocks: z.tuple([
      z.object({
        points: z.array(
          z.object({ label: z.string(), tags: z.array(z.string()) }),
        ),
      }),
    ]),
  }),
});

describe("the network on the dashboard, whatever a contact lists", () => {
  it("keeps every contact when one has more than thirty tags, and says how many more", async () => {
    const tags = Array.from({ length: 32 }, (_, index) => `tag-${index + 1}`);
    const load = await served([
      createTestAgent({
        name: "Broad",
        status: "approved",
        skills: [skill("One", tags.slice(0, 16)), skill("Two", tags.slice(16))],
      }),
      createTestAgent({
        name: "Narrow",
        status: "approved",
        skills: [skill("Three", ["tag-1"])],
      }),
    ]);

    const shown = [...tags.slice(0, 29), "+3 more"];
    const [network] = networkSchema.parse(await load("agent-network")).view
      .blocks;
    const agents = network.tabs.find(({ id }) => id === "agents")?.blocks[0];
    expect(agents?.items).toEqual([
      { title: "Broad · Broad's Brain", tags: shown },
      { title: "Narrow · Narrow's Brain", tags: ["tag-1"] },
    ]);

    const [map] = mapSchema.parse(await load("agent-proximity")).view.blocks;
    expect(map.points).toEqual([
      { label: "Broad", tags: shown },
      { label: "Narrow", tags: ["tag-1"] },
    ]);
  });

  it("shows the first two hundred skills and says how many there are", async () => {
    const load = await served([
      createTestAgent({
        name: "Broad",
        status: "approved",
        skills: Array.from({ length: 203 }, (_, index) =>
          skill(`Skill ${index + 1}`, ["tag"]),
        ),
      }),
    ]);

    const [network] = networkSchema.parse(await load("agent-network")).view
      .blocks;
    const skills = network.tabs.find(({ id }) => id === "skills");
    expect(skills?.count).toBe(203);
    expect(skills?.blocks).toMatchObject([
      {
        type: "notice",
        text: "Skills: the first 200 of 203 are shown here.",
      },
      { type: "list" },
    ]);
    expect(skills?.blocks[1]?.items).toHaveLength(200);
  });
});
