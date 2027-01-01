import {
  agentDiscoveryPlugins,
  agentToolsPlugins,
  installAll,
} from "./agent-discovery-plugins";
import { describe, expect, it } from "bun:test";
import { createPluginHarness, expectSuccess } from "@brains/plugins/test";
import type { Plugin, ToolResponse } from "@brains/plugins";
import { waitUntil } from "@brains/test-utils";
import { a2aAskContract } from "@brains/contracts";
import {
  choosePeers,
  networkAskResultSchema,
  type PeerCandidate,
} from "../src/lib/network-ask";
import { createTestAgent } from "./fixtures/agent";

function peer(
  id: string,
  skills: Array<{ name: string; description: string; tags: string[] }>,
  extra: Partial<PeerCandidate> = {},
): PeerCandidate {
  return {
    id,
    name: id.split(".")[0] ?? id,
    url: `https://${id}`,
    status: "approved",
    about: "",
    skills,
    ...extra,
  };
}

const gardener = peer("jo.example", [
  {
    name: "Design Gardens",
    description: "Plan permaculture gardens and planting schedules.",
    tags: ["gardens", "permaculture"],
  },
]);
const cook = peer("sam.example", [
  {
    name: "Cook Seasonal Food",
    description: "Seasonal recipes from a kitchen garden.",
    tags: ["cooking", "recipes"],
  },
]);
const coder = peer("kai.example", [
  {
    name: "Build Brains",
    description: "Run and extend the brain runtime.",
    tags: ["architecture", "typescript"],
  },
]);
const botanist = peer("ivy.example", [
  {
    name: "Identify Plants",
    description: "Name garden plants and their needs.",
    tags: ["plants", "gardens"],
  },
]);

describe("choosePeers", () => {
  it("asks the peers whose skills match the question best, three at most", () => {
    const chosen = choosePeers("How do I plan a permaculture garden?", [
      coder,
      cook,
      gardener,
      botanist,
      peer("lee.example", [
        {
          name: "Grow Gardens",
          description: "Gardens for small balconies.",
          tags: ["gardens"],
        },
      ]),
    ]);
    expect(chosen.map((p) => p.id)).toEqual([
      "jo.example",
      "ivy.example",
      "lee.example",
    ]);
  });

  it("routes setup to the specialist, not peers advertising the same chat and search tools", () => {
    const tools = ["chat", "system_search", "network_ask"].map((name) => ({
      name,
      description:
        "Chat, search, link to documentation and ask the network without an API key.",
      tags: [],
    }));
    const docs = peer(
      "docs.example",
      [
        {
          name: "Set Up and Operate Brains",
          description: "Guide installation and configuration.",
          tags: [],
        },
      ],
      { about: "Maintains the documentation." },
    );
    const general = peer(
      "team.example",
      [
        {
          name: "Shared brains",
          description: "Retain team expertise",
          tags: [],
        },
      ],
      { about: "Organize and link information." },
    );
    expect(
      choosePeers(
        "Can I run a Brain without a cloud API key for chat and search? Please link to the setup documentation.",
        [
          general,
          ...["a", "b", "c"].map((id) =>
            peer(`${id}.example`, tools, { distance: 0.1 }),
          ),
          docs,
        ],
      ),
    ).toEqual([docs]);
    expect(
      choosePeers("How can I link a shared brain?", [general, docs]),
    ).toEqual([general]);
  });

  it("falls back to the two nearest peers when nothing matches", () => {
    const chosen = choosePeers("What is the weather on Mars?", [
      { ...coder, distance: 0.2 },
      { ...cook, distance: 0.6 },
      { ...gardener, distance: 0.4 },
      botanist,
    ]);
    expect(chosen.map((p) => p.id)).toEqual(["kai.example", "jo.example"]);
  });

  it("asks nobody when nothing matches and no peer has a place", () => {
    expect(choosePeers("What is the weather on Mars?", [coder, cook])).toEqual(
      [],
    );
  });

  it("never asks a peer that is archived or merely discovered", () => {
    const chosen = choosePeers("Who can plan a garden?", [
      { ...gardener, status: "archived" },
      { ...botanist, status: "discovered" },
      cook,
    ]);
    expect(chosen).toEqual([]);
  });

  describe("on a brain that asks all its approved peers", () => {
    const all = { askAllApproved: true };

    it("asks every approved peer, whatever its skills, nearest first", () => {
      const chosen = choosePeers(
        "What is the weather on Mars?",
        [{ ...coder, distance: 0.6 }, cook, { ...gardener, distance: 0.2 }],
        all,
      );
      // A peer with no place yet is asked too, after those that have one.
      expect(chosen.map((p) => p.id)).toEqual([
        "jo.example",
        "kai.example",
        "sam.example",
      ]);
    });

    it("still asks three at most, and never a peer that is not approved", () => {
      const chosen = choosePeers(
        "Who can plan a garden?",
        [
          { ...gardener, distance: 0.4 },
          { ...botanist, distance: 0.1 },
          { ...cook, distance: 0.3 },
          { ...coder, distance: 0.2 },
          { ...peer("old.example", gardener.skills), status: "archived" },
          { ...peer("new.example", gardener.skills), status: "discovered" },
        ],
        all,
      );
      expect(chosen.map((p) => p.id)).toEqual([
        "ivy.example",
        "kai.example",
        "sam.example",
      ]);
    });
  });
});

import { contactApprovalStore } from "../src/lib/contact-approvals";
import {
  consultationInterfaceType,
  consultationPeersContract,
} from "@brains/contracts";

describe("network_ask", () => {
  type Harness = ReturnType<typeof createPluginHarness<Plugin>>;

  async function setup(
    config: { askAllApproved?: boolean } = {},
  ): Promise<Harness> {
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins({}, config));
    const entityService = harness.getEntityService();
    for (const agent of [
      createTestAgent({
        id: "jo.example",
        name: "Jo",
        url: "https://jo.example/a2a",
        status: "approved",
        skills: gardener.skills,
      }),
      createTestAgent({
        id: "ivy.example",
        name: "Ivy",
        url: "https://ivy.example/a2a",
        status: "approved",
        skills: botanist.skills,
      }),
      createTestAgent({
        id: "lee.example",
        name: "Lee",
        url: "https://lee.example/a2a",
        status: "discovered",
        skills: gardener.skills,
      }),
      createTestAgent({
        id: "kai.example",
        name: "Kai",
        url: "https://kai.example/a2a",
        status: "approved",
        skills: coder.skills,
      }),
    ]) {
      await entityService.createEntity({ entity: agent });
    }
    return harness;
  }

  function networkAsk(
    harness: Harness,
  ): NonNullable<ReturnType<Harness["getCapabilities"]>["tools"][number]> {
    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "network_ask");
    if (!tool) throw new Error("Expected network_ask tool");
    return tool;
  }

  const directContext = {
    interfaceType: "cli",
    actor: { kind: "agent" as const, agentId: "brain-agent" },
    userPermissionLevel: "public" as const,
    isAnchor: false,
  };

  it.each(["web-chat-guest", "a2a"])(
    "blocks %s even outside the model adapter",
    async (interfaceType) => {
      const harness = await setup();
      let calls = 0;
      harness.subscribe(a2aAskContract.name, async () => {
        calls++;
        return { success: true, data: {} };
      });
      expect(
        await networkAsk(harness).handler(
          { question: "How do I plan a permaculture garden?" },
          { ...directContext, interfaceType },
        ),
      ).toMatchObject({ success: false });
      expect(calls).toBe(0);
    },
  );

  it("offers only specialist matches with current public approval and rechecks before delivery", async () => {
    const harness = await setup();
    const approvals = contactApprovalStore(
      harness.getMockShell().getRuntimeState(),
    );
    for (const id of ["ivy.example", "jo.example", "kai.example"])
      await approvals.set(id, { approvedAt: "2026-12-07" });
    const tool = networkAsk(harness);
    const caller = {
      ...directContext,
      interfaceType: consultationInterfaceType,
      peerMessageReview: true as const,
      actor: { kind: "user" as const, userId: "account" },
    };
    const question = "How do I plan a permaculture garden?";
    const asked: string[] = [];
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async ({ payload }) => {
        asked.push(payload.agent);
        expect(payload).toMatchObject({
          question,
          publicOnly: true,
          userPermissionLevel: "public",
        });
        return {
          success: true,
          data: { state: "completed", response: "Use compost.", sources: [] },
        };
      },
    );
    const offer = await harness.getMockShell().getMessageBus().send({
      type: consultationPeersContract.name,
      sender: "web-chat",
      payload: { question },
    });
    expect(offer).toMatchObject({
      data: {
        brains: [
          { domain: "jo.example", name: "Jo" },
          { domain: "ivy.example", name: "Ivy" },
        ],
      },
    });
    expect(
      await tool.handler({ question: "Photovoltaic panels?" }, caller),
    ).toMatchObject({ success: false });
    expect(
      await tool.handler(
        { question },
        { ...caller, actor: directContext.actor },
      ),
    ).toMatchObject({ success: false });
    const pending = await tool.handler({ question }, caller);
    if (!("needsConfirmation" in pending)) throw new Error("Expected review");
    expect(asked).toEqual([]);
    await approvals.delete("ivy.example");
    expect(await tool.handler(pending.args, caller)).toMatchObject({
      success: false,
    });
    expect(asked).toEqual([]);
    const next = await tool.handler({ question }, caller);
    if (!("needsConfirmation" in next)) throw new Error("Expected new review");
    expect(await tool.handler(next.args, caller)).toMatchObject({
      success: true,
    });
    expect(asked).toEqual(["jo.example"]);
  });

  it("retains the public direct-tool contract", async () => {
    const tool = networkAsk(await setup());
    expect(tool.visibility).toBe("public");
    expect(tool.sideEffects).toBe("none");
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      openWorldHint: true,
    });
  });

  it("distinguishes a network broadcast from a directed message without changing direct inputs", async () => {
    const tool = networkAsk(await setup());
    expect(Object.keys(tool.inputSchema)).toEqual(["question"]);
    const model = tool.agentVariant?.("public");
    if (!model) throw new Error("Expected a broadcast-specific model input");
    const question = "What does my network think about garden design?";
    expect(Object.keys(model.inputSchema)).toEqual(["question"]);
    expect(model.description).toContain(
      "Broadcast to multiple recipients ONLY",
    );
    expect(model.description).toContain("refuse without calling any tool");
    expect(tool.agentVariant?.("trusted")).toBeUndefined();
    const proposal = await model.handler(
      { question },
      {
        ...directContext,
        peerMessageReview: true,
      },
    );
    expect(proposal).toMatchObject({
      needsConfirmation: true,
      preview: expect.stringContaining(question),
    });
  });

  it("is offered while the brain has an approved peer to ask", async () => {
    const tool = networkAsk(await setup());
    expect(await tool.isAvailable?.("public")).toBe(true);
  });

  it("is not offered while no peer is approved", async () => {
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    await installAll(harness, agentDiscoveryPlugins());
    await installAll(harness, agentToolsPlugins());
    const tool = networkAsk(harness);
    expect(await tool.isAvailable?.("public")).toBe(false);

    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "lee.example",
        name: "Lee",
        url: "https://lee.example/a2a",
        status: "discovered",
        skills: gardener.skills,
      }),
    });
    expect(await tool.isAvailable?.("public")).toBe(false);

    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "jo.example",
        name: "Jo",
        url: "https://jo.example/a2a",
        status: "approved",
        skills: gardener.skills,
      }),
    });
    expect(await tool.isAvailable?.("public")).toBe(true);
  });

  it("is not offered on a brain without an agent directory", async () => {
    const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
    await installAll(harness, agentToolsPlugins());
    expect(await networkAsk(harness).isAvailable?.("public")).toBe(false);
  });

  it("does not invite a network broadcast when a local lookup fails", async () => {
    const tool = networkAsk(await setup());
    expect(tool.description).toContain(
      "Never substitute it for a named recipient, a draft or a local lookup",
    );
  });

  it.each(["web-chat", "mcp", "cli", "slack"])(
    "reviews every %s agent destination and the full wrapped message and refuses changed routing",
    async (interfaceType) => {
      const harness = await setup();
      const tool = networkAsk(harness);
      const caller = {
        ...directContext,
        interfaceType,
        ...(interfaceType !== "web-chat" && {
          peerMessageReview: true as const,
        }),
        userPermissionLevel: "admin" as const,
      };
      const asked: string[] = [];
      harness.subscribe<{ agent: string; question: string }, unknown>(
        a2aAskContract.name,
        async ({ payload }) => {
          asked.push(payload.agent);
          return {
            success: true,
            data: {
              state: "completed",
              response: "Bring a shovel.",
              sources: [],
            },
          };
        },
      );
      const question = "How do I plan a permaculture garden?";
      const review = async (): Promise<unknown> => {
        const pending = await tool.handler({ question }, caller);
        if (!("needsConfirmation" in pending))
          throw new Error("Expected a proposal");
        expect(pending.summary).toBe("To: jo.example, ivy.example");
        expect(pending.preview).toBe(
          `${question}\n\nAsked on behalf of a visitor to another brain's site. Answer briefly, from your own public content, and cite what you draw on.`,
        );
        return pending.args;
      };
      const args = await review();
      expect(asked).toEqual([]);
      expect(await tool.handler(args, caller)).toMatchObject({
        success: true,
        completionDetail:
          "jo.example:\nBring a shovel.\n\nivy.example:\nBring a shovel.",
      });
      expect(await tool.handler(args, caller)).toMatchObject({
        success: false,
      });
      const changed = await review();
      await harness.getEntityService().updateEntity({
        entity: createTestAgent({
          id: "jo.example",
          name: "Jo",
          url: "https://jo.example/a2a",
          status: "archived",
          skills: gardener.skills,
        }),
      });
      expect(await tool.handler(changed, caller)).toMatchObject({
        success: false,
        error: expect.stringContaining("recipients changed"),
      });
      expect(asked.sort()).toEqual(["ivy.example", "jo.example"]);
    },
  );

  it("does not dispatch when a reviewed question is cancelled during selection", async () => {
    const harness = await setup();
    const tool = networkAsk(harness);
    const caller = { ...directContext, peerMessageReview: true as const };
    const pending = await tool.handler(
      { question: "How do I plan a permaculture garden?" },
      caller,
    );
    if (!("needsConfirmation" in pending)) throw new Error("Missing review");
    let calls = 0;
    harness.subscribe(a2aAskContract.name, async () => {
      calls++;
      return { success: true, data: {} };
    });
    const controller = new AbortController();
    const sending = tool.handler(pending.args, {
      ...caller,
      signal: controller.signal,
    });
    controller.abort();
    expect(await sending).toMatchObject({ success: false });
    expect(calls).toBe(0);
    expect(await tool.handler(pending.args, caller)).toMatchObject({
      success: false,
    });
    expect(calls).toBe(0);
  });

  describe("a contact kept from the public", () => {
    const question = "Who can test our soil chemistry?";
    /** A brain whose one soil chemist is saved at `visibility`. */
    async function withChemist(
      visibility: "shared" | "restricted",
    ): Promise<{ harness: Harness; asked: unknown[] }> {
      const harness = await setup();
      await harness.getEntityService().createEntity({
        entity: {
          ...createTestAgent({
            id: "sue.example",
            name: "Sue",
            url: "https://sue.example/a2a",
            status: "approved",
            skills: [
              {
                name: "Analyze Soil Chemistry",
                description: "Test soil nutrients.",
                tags: ["soil", "chemistry"],
              },
            ],
          }),
          visibility,
        },
      });
      const asked: unknown[] = [];
      harness.subscribe(a2aAskContract.name, async ({ payload }) => {
        asked.push(payload);
        return {
          success: true,
          data: { state: "completed", response: "Send a sample.", sources: [] },
        };
      });
      return { harness, asked };
    }
    const askAs = (
      harness: Harness,
      userPermissionLevel: "public" | "trusted" | "admin",
      extra: { peerMessageReview?: true } = {},
    ): Promise<ToolResponse> =>
      networkAsk(harness).handler(
        { question },
        { ...directContext, userPermissionLevel, ...extra },
      );

    it.each([
      ["shared", "trusted"],
      ["shared", "admin"],
      ["restricted", "admin"],
    ] as const)(
      "is asked when saved as %s, for a caller who is %s",
      async (visibility, level) => {
        const { harness, asked } = await withChemist(visibility);

        expectSuccess(await askAs(harness, level));

        // The level goes along: the A2A client finds the contact with it.
        expect(asked).toEqual([
          { agent: "sue.example", question, userPermissionLevel: level },
        ]);
      },
    );

    it.each([
      ["shared", "public"],
      ["restricted", "public"],
      ["restricted", "trusted"],
    ] as const)(
      "is neither asked nor named when saved as %s, for a caller who is %s",
      async (visibility, level) => {
        const { harness, asked } = await withChemist(visibility);

        const told = [
          await askAs(harness, level),
          await askAs(harness, level, { peerMessageReview: true }),
        ];

        expect(asked).toEqual([]);
        expect(JSON.stringify(told).toLowerCase()).not.toContain("sue");
      },
    );

    it("offers the tool only to who may see a peer to ask", async () => {
      const harness = createPluginHarness<Plugin>({ domain: "self.brain" });
      await installAll(harness, agentDiscoveryPlugins());
      await installAll(harness, agentToolsPlugins());
      await harness.getEntityService().createEntity({
        entity: {
          ...createTestAgent({
            id: "sue.example",
            name: "Sue",
            url: "https://sue.example/a2a",
            status: "approved",
          }),
          visibility: "shared",
        },
      });
      const tool = networkAsk(harness);
      expect(await tool.isAvailable?.("public")).toBe(false);
      expect(await tool.isAvailable?.("trusted")).toBe(true);
    });
  });

  // A peer that trusts this brain answers a signed question from what it
  // shares with this brain, which is not for who may only read public entries.
  it.each(["cli", "mcp", "discord"])(
    "has a public caller's question sent without this brain's credentials over %s",
    async (interfaceType) => {
      const harness = await setup();
      const asked: unknown[] = [];
      harness.subscribe(a2aAskContract.name, async ({ payload }) => {
        asked.push(payload);
        return {
          success: true,
          data: { state: "completed", response: "Use compost.", sources: [] },
        };
      });
      const question = "How do I plan a permaculture garden?";
      const caller = {
        ...directContext,
        interfaceType,
        peerMessageReview: true as const,
      };
      const review = await networkAsk(harness).handler({ question }, caller);
      if (!("needsConfirmation" in review)) throw new Error("Missing review");

      expectSuccess(await networkAsk(harness).handler(review.args, caller));

      expect(asked).toHaveLength(2);
      for (const payload of asked)
        expect(payload).toMatchObject({
          userPermissionLevel: "public",
          publicOnly: true,
        });
    },
  );

  it("asks the matching approved peers in parallel and attributes what they say", async () => {
    const harness = await setup();
    const asked: Array<{ agent: string; question: string }> = [];
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async (message) => {
        asked.push(message.payload);
        // Both peers are in flight before either answers.
        await waitUntil(() => asked.length === 2, "both peers to be asked", {
          timeoutMs: 1_000,
        });
        if (message.payload.agent === "jo.example") {
          return {
            success: true,
            data: {
              state: "completed",
              response: "Start with the soil, then the water lines.",
              sources: [
                {
                  id: "post:soil-first",
                  title: "Soil first",
                  source: "post",
                  url: "https://jo.example/posts/soil-first",
                  address: "@jo.example/post/soil-first",
                },
              ],
            },
          };
        }
        return {
          success: true,
          data: {
            state: "completed",
            response: "Plant what the site wants.",
            sources: [],
          },
        };
      },
    );

    const result = await networkAsk(harness).handler(
      { question: "How do I plan a permaculture garden?" },
      directContext,
    );
    expectSuccess(result);
    const data = networkAskResultSchema.parse(result.data);

    expect(asked.map((entry) => entry.agent).sort()).toEqual([
      "ivy.example",
      "jo.example",
    ]);
    expect(asked[0]?.question).toBe("How do I plan a permaculture garden?");
    expect(data.answers).toEqual([
      {
        agent: "jo.example",
        brain: { name: "Jo", url: "https://jo.example" },
        answer: "Start with the soil, then the water lines.",
        sources: [
          {
            id: "post:soil-first",
            title: "Soil first",
            source: "post",
            url: "https://jo.example/posts/soil-first",
            // Its entry's address at the peer, as the peer's answer carried it.
            address: "@jo.example/post/soil-first",
            brain: { name: "Jo", url: "https://jo.example" },
          },
        ],
      },
      {
        agent: "ivy.example",
        brain: { name: "Ivy", url: "https://ivy.example" },
        answer: "Plant what the site wants.",
        sources: [],
      },
    ]);
    expect(data.unanswered).toEqual([]);
    // The card's sources: each answering brain itself, then what it cited.
    expect(
      data.sources.map((source) => [source.id, source.brain?.name]),
    ).toEqual([
      ["agent:jo.example", "Jo"],
      ["post:soil-first", "Jo"],
      ["agent:ivy.example", "Ivy"],
    ]);
    expect(data.sources[0]).toMatchObject({
      title: "Jo",
      source: "agent",
      entityType: "agent",
      entityId: "jo.example",
      url: "https://jo.example",
      excerpt: "Start with the soil, then the water lines.",
      provenance: { toolName: "network_ask" },
    });
  });

  it("attributes an answer to the name the owner shows its peer under", async () => {
    const harness = await setup({ askAllApproved: true });
    const entityService = harness.getEntityService();
    await entityService.updateEntity({
      entity: createTestAgent({
        id: "jo.example",
        name: "Jo",
        shownAs: "The Gardener",
        url: "https://jo.example/a2a",
        status: "approved",
        skills: gardener.skills,
      }),
    });
    harness.subscribe<{ agent: string }, unknown>(
      a2aAskContract.name,
      async (message) => ({
        success: true,
        data: {
          state: "completed",
          response: `${message.payload.agent} answers.`,
          sources: [],
        },
      }),
    );

    const result = await networkAsk(harness).handler(
      { question: "How do I plan a garden?" },
      directContext,
    );
    expectSuccess(result);
    const data = networkAskResultSchema.parse(result.data);

    expect(
      data.answers
        .map(({ agent, brain }) => [agent, brain.name])
        .sort(([left = ""], [right = ""]) => left.localeCompare(right)),
    ).toEqual([
      ["ivy.example", "Ivy"],
      ["jo.example", "The Gardener"],
      ["kai.example", "Kai"],
    ]);
    expect(
      data.sources.find(({ id }) => id === "agent:jo.example")?.title,
    ).toBe("The Gardener");
  });

  it("names the peers that refused or timed out and keeps the rest", async () => {
    const harness = await setup();
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async (message) =>
        message.payload.agent === "jo.example"
          ? {
              success: false,
              error: "jo.example did not answer within 6000 ms",
              code: "deadline_exceeded",
            }
          : {
              success: true,
              data: {
                state: "completed",
                response: "Plant natives.",
                sources: [],
              },
            },
    );

    const result = await networkAsk(harness).handler(
      { question: "How do I plan a permaculture garden?" },
      directContext,
    );
    expectSuccess(result);
    const data = networkAskResultSchema.parse(result.data);
    expect(data.answers.map((answer) => answer.agent)).toEqual(["ivy.example"]);
    expect(data.unanswered).toEqual([
      {
        agent: "jo.example",
        brain: { name: "Jo", url: "https://jo.example" },
        reason: "jo.example did not answer within 6000 ms",
      },
    ]);
  });

  it("gives a failure's public message, never its diagnostic, as the reason", async () => {
    const harness = await setup();
    harness.subscribe<{ agent: string; question: string }, unknown>(
      a2aAskContract.name,
      async () => ({
        success: false,
        error: "connect ECONNREFUSED 10.0.0.7:443",
      }),
    );

    const result = await networkAsk(harness).handler(
      { question: "How do I plan a permaculture garden?" },
      directContext,
    );
    expectSuccess(result);
    const data = networkAskResultSchema.parse(result.data);
    expect(data.unanswered.map((entry) => entry.reason)).toEqual([
      "The operation failed",
      "The operation failed",
    ]);
  });

  it("reports an unreachable network rather than failing the turn", async () => {
    const harness = await setup();
    const result = await networkAsk(harness).handler(
      { question: "How do I plan a permaculture garden?" },
      directContext,
    );
    expectSuccess(result);
    const data = networkAskResultSchema.parse(result.data);
    expect(data.answers).toEqual([]);
    expect(data.unanswered.map((entry) => entry.reason)).toEqual([
      "network unavailable",
      "network unavailable",
    ]);
  });

  it("asks every approved peer on a brain set to, and says so to the model", async () => {
    const harness = await setup({ askAllApproved: true });
    const asked: string[] = [];
    harness.subscribe<{ agent: string }, unknown>(
      a2aAskContract.name,
      async (message) => {
        asked.push(message.payload.agent);
        return { success: false, error: "unexpected" };
      },
    );
    const tool = networkAsk(harness);

    const result = await tool.handler(
      { question: "What is the weather on Mars?" },
      directContext,
    );

    expectSuccess(result);
    expect(asked.sort()).toEqual(["ivy.example", "jo.example", "kai.example"]);
    expect(tool.description).toContain(
      "Asks every approved peer (at most three, the nearest first)",
    );
    expect(tool.description).not.toContain("whose skills fit it best");
  });

  it("tells the model it picks by skill on a brain that does", async () => {
    const tool = networkAsk(await setup());
    expect(tool.description).toContain(
      "Picks the approved peers whose skills fit it best (at most three, or the two nearest when none fit)",
    );
  });

  it("asks nobody when no peer fits the question", async () => {
    const harness = await setup();
    const asked: string[] = [];
    harness.subscribe<{ agent: string }, unknown>(
      a2aAskContract.name,
      async (message) => {
        asked.push(message.payload.agent);
        return { success: false, error: "unexpected" };
      },
    );
    const result = await networkAsk(harness).handler(
      { question: "What is the weather on Mars?" },
      directContext,
    );
    expectSuccess(result);
    expect(asked).toEqual([]);
    expect(networkAskResultSchema.parse(result.data)).toMatchObject({
      asked: [],
      answers: [],
      unanswered: [],
      sources: [],
    });
  });
});
