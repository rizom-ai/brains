import {
  agentDiscoveryPlugins,
  agentToolsPlugins,
  installAll,
} from "./agent-discovery-plugins";
import { describe, expect, it } from "bun:test";
import {
  confirmationArgs,
  createPluginHarness,
  expectConfirmation,
  expectSuccess,
} from "@brains/plugins/test";
import type { Plugin } from "@brains/plugins";
import {
  a2aAskContract,
  a2aTrustedSkillsContract,
  type TrustedSkillsAskResponse,
} from "@brains/contracts";
import { createTestAgent } from "./fixtures/agent";
import { buildAgentNetworkWidgetData } from "../src/lib/agent-network-widget";
import { trustedSkillsByAgent } from "../src/lib/trusted-skills";

type Harness = ReturnType<typeof createPluginHarness<Plugin>>;

/** A skill Jo shows only the brains it trusts, this one among them. */
const soilChemistry = {
  id: "analyze-soil-chemistry",
  name: "Analyze Soil Chemistry",
  description: "Test soil nutrients and pH before planting.",
  tags: ["soil", "chemistry"],
};

const gardens = [
  {
    name: "Design Gardens",
    description: "Plan permaculture gardens and planting schedules.",
    tags: ["gardens", "permaculture"],
  },
];

const question = "Who can test our soil chemistry?";

/**
 * A brain keeps the skills its peers show it alone apart from their
 * directory records, and lets only the people it trusts use them to find
 * the peer a question should go to.
 */
describe("skills a peer shows only this brain", () => {
  async function setup(): Promise<{
    harness: Harness;
    answers: Map<string, TrustedSkillsAskResponse>;
    asked: string[];
  }> {
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    for (const [id, status] of [
      ["jo.example", "approved"],
      ["kai.example", "approved"],
    ] satisfies Array<[string, "approved" | "discovered"]>) {
      await harness.getEntityService().createEntity({
        entity: createTestAgent({
          id,
          name: id.split(".")[0] ?? id,
          url: `https://${id}/a2a`,
          status,
          skills: gardens,
        }),
      });
    }
    const answers = new Map<string, TrustedSkillsAskResponse>([
      ["jo.example", { status: "found", skills: [soilChemistry] }],
      ["kai.example", { status: "found", skills: [] }],
    ]);
    harness.subscribe<{ agent: string }, TrustedSkillsAskResponse>(
      a2aTrustedSkillsContract.name,
      async ({ payload }) => ({
        success: true,
        data: answers.get(payload.agent) ?? {
          status: "refused",
          code: "agent_not_saved",
          error: `Agent ${payload.agent} is not saved.`,
        },
      }),
    );
    const asked: string[] = [];
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async ({ payload }) => {
        asked.push(payload.agent);
        return {
          success: true,
          data: { state: "completed", response: "Send a sample.", sources: [] },
        };
      },
    );
    return { harness, answers, asked };
  }

  async function refresh(harness: Harness): Promise<void> {
    const check = harness
      .getMockShell()
      .getRecurringCheck("agent-discovery:agent-card-refresh");
    if (!check) throw new Error("Expected the agent card refresh");
    await check.run({ signal: new AbortController().signal });
  }

  async function ask(
    harness: Harness,
    level: "public" | "trusted" | "admin",
  ): Promise<void> {
    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "network_ask");
    if (!tool) throw new Error("Expected network_ask");
    await tool.handler(
      { question },
      {
        interfaceType: "mcp",
        actor: { kind: "agent", agentId: "brain-agent" },
        userPermissionLevel: level,
        isAnchor: false,
      },
    );
  }

  it("lets a trusted asker reach a peer by a skill it shows only this brain", async () => {
    const { harness, asked } = await setup();
    await refresh(harness);

    await ask(harness, "trusted");

    expect(asked).toEqual(["jo.example"]);
  });

  it("never lets a public asker use what a peer shows only this brain", async () => {
    const { harness, asked } = await setup();
    await refresh(harness);

    await ask(harness, "public");

    expect(asked).toEqual([]);
  });

  it("keeps them out of the peer's directory record", async () => {
    const { harness } = await setup();
    const before = await harness
      .getEntityService()
      .getEntity({ entityType: "agent", id: "jo.example" });

    await refresh(harness);

    const after = await harness
      .getEntityService()
      .getEntity({ entityType: "agent", id: "jo.example" });
    expect(after?.content).toBe(before?.content);
    expect(after?.content).not.toContain("Soil Chemistry");
  });

  it("shows them on the agent network to those who may read what it shares", async () => {
    const { harness } = await setup();
    await refresh(harness);
    const context = {
      entityService: harness.getEntityService(),
      runtimeState: harness.getMockShell().getRuntimeState(),
    };
    const skillNames = async (
      scope: "public" | "shared" | "restricted",
    ): Promise<string[]> =>
      (await buildAgentNetworkWidgetData(context, scope)).skills.map(
        ({ name }) => name,
      );

    expect(await skillNames("shared")).toContain("Analyze Soil Chemistry");
    expect(await skillNames("restricted")).toContain("Analyze Soil Chemistry");
    const anonymous = await buildAgentNetworkWidgetData(context, "public");
    expect(
      anonymous.agents.all.find(({ id }) => id === "jo.example")?.home,
    ).toBe("https://jo.example");
    expect(
      anonymous.skills.find(({ id }) => id === "jo.example:0")?.description,
    ).toBe(gardens[0]?.description);
    expect(JSON.stringify(anonymous)).not.toContain(soilChemistry.description);
    expect(await skillNames("public")).not.toContain("Analyze Soil Chemistry");
  });

  it("are none at all for a public scope, whatever peers show", async () => {
    const { harness } = await setup();
    await refresh(harness);
    const context = { runtimeState: harness.getMockShell().getRuntimeState() };

    expect((await trustedSkillsByAgent(context, "public")).size).toBe(0);
    expect(
      (await trustedSkillsByAgent(context, "shared"))
        .get("jo.example")
        ?.map(({ name }) => name),
    ).toContain("Analyze Soil Chemistry");
  });

  it("drops them once the peer no longer shows them", async () => {
    const { harness, answers, asked } = await setup();
    await refresh(harness);
    answers.set("jo.example", { status: "found", skills: [] });

    await refresh(harness);
    await ask(harness, "admin");

    expect(asked).toEqual([]);
  });

  it("drops them once this brain may no longer ask the peer", async () => {
    const { harness, answers, asked } = await setup();
    await refresh(harness);
    answers.set("jo.example", {
      status: "refused",
      code: "agent_not_approved",
      error: "Agent jo.example is not approved yet. Approve it first.",
    });

    await refresh(harness);
    await ask(harness, "admin");

    expect(asked).toEqual([]);
  });

  it("keeps what a peer saved above public shows, for as long as it is saved", async () => {
    const { harness } = await setup();
    const entities = harness.getEntityService();
    const saved = await entities.getEntity({
      entityType: "agent",
      id: "jo.example",
    });
    if (!saved) throw new Error("Expected Jo to be saved");
    await entities.updateEntity({ entity: { ...saved, visibility: "shared" } });
    const context = { runtimeState: harness.getMockShell().getRuntimeState() };
    const shown = async (): Promise<string[]> => [
      ...(await trustedSkillsByAgent(context, "shared")).keys(),
    ];

    await refresh(harness);
    expect(await shown()).toEqual(["jo.example"]);

    await entities.deleteEntity({ entityType: "agent", id: "jo.example" });
    await refresh(harness);
    expect(await shown()).toEqual([]);
  });

  it("keeps them while the peer cannot be reached", async () => {
    const { harness, answers, asked } = await setup();
    await refresh(harness);
    answers.set("jo.example", {
      status: "refused",
      code: "peer_failed",
      error: "jo.example did not answer",
    });

    await refresh(harness);
    await ask(harness, "trusted");

    expect(asked).toEqual(["jo.example"]);
  });

  it("asks a peer it connects to, so one that already trusts this brain counts at once", async () => {
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    const card = {
      name: "Sam",
      url: "https://sam.example/a2a",
      description: "Sam's brain.",
      skills: [],
      supportsAuthenticatedExtendedCard: true,
    };
    const network = {
      fetch: async (): Promise<Response> => Response.json(card),
    };
    await installAll(harness, agentDiscoveryPlugins(network));
    await installAll(harness, agentToolsPlugins(network));
    const asked: string[] = [];
    harness.subscribe<{ agent: string }, TrustedSkillsAskResponse>(
      a2aTrustedSkillsContract.name,
      async ({ payload }) => {
        asked.push(payload.agent);
        return {
          success: true,
          data: { status: "found", skills: [soilChemistry] },
        };
      },
    );
    const asks: string[] = [];
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async ({ payload }) => {
        asks.push(payload.agent);
        return {
          success: true,
          data: { state: "completed", response: "Send a sample.", sources: [] },
        };
      },
    );

    const confirmation = await harness.executeTool("agent_connect", {
      source: { kind: "url", url: "sam.example" },
    });
    expectConfirmation(confirmation);
    expectSuccess(
      await harness.executeTool(
        "agent_connect",
        confirmationArgs(confirmation),
      ),
    );
    await ask(harness, "trusted");

    expect(asked).toEqual(["sam.example"]);
    expect(asks).toEqual(["sam.example"]);
  });
});
