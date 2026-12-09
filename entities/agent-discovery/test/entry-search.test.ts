import { describe, expect, it } from "bun:test";
import {
  a2aEntrySearchContract,
  entrySearchAcrossBrainsContract,
  type EntrySearchResponse,
  type EntrySearchVector,
} from "@brains/contracts";
import type { Plugin } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { contactApprovalStore } from "../src/lib/contact-approvals";
import { agentDiscoveryPlugins, installAll } from "./agent-discovery-plugins";
import { createTestAgent } from "./fixtures/agent";
import {
  searchAcrossBrains,
  type EntrySearchAcrossDeps,
} from "../src/lib/entry-search";

type Asked = Parameters<EntrySearchAcrossDeps["search"]>[0];

const meaning: EntrySearchVector = {
  model: "openai:text-embedding-3-small",
  dimensions: 2,
  promptRevision: 0,
  values: [0.6, 0.8],
};

/** The connected brains, each answering as told, keeping what it was asked. */
function network(
  answers: Record<string, EntrySearchResponse | "silent" | "unavailable">,
  clock: { now: number } = { now: 0 },
  embed: EntrySearchAcrossDeps["embed"] = async () => undefined,
): EntrySearchAcrossDeps & { asked: Asked[]; embedded: string[] } {
  const asked: Asked[] = [];
  const embedded: string[] = [];
  return {
    asked,
    embedded,
    embed: async (query): ReturnType<EntrySearchAcrossDeps["embed"]> => {
      embedded.push(query);
      return embed(query);
    },
    connected: async () => Object.keys(answers),
    search: async (request): ReturnType<EntrySearchAcrossDeps["search"]> => {
      asked.push(request);
      const answer = answers[request.brain];
      if (answer === "silent") return new Promise(() => {});
      if (answer === "unavailable" || answer === undefined) return undefined;
      return answer;
    },
    timeoutMs: 20,
    now: () => clock.now,
    busyUntil: new Map(),
  };
}

const tea = {
  entityType: "post",
  id: "tea",
  title: "Tea Ceremonies",
  excerpt: "Steep it",
  url: "https://yeehaa.io/essays/tea",
  score: 0.9,
};

describe("searching the brains this brain is connected with", () => {
  it("asks each in parallel and names each one's entries by their address", async () => {
    const deps = network({
      "yeehaa.io": { status: "found", results: [tea] },
      "rizom.ai": { status: "found", results: [] },
    });

    const answer = await searchAcrossBrains(deps, {
      query: "tea",
      limit: 5,
      brains: "all",
      userPermissionLevel: "trusted",
    });

    expect(answer).toEqual({
      others: [
        {
          brain: "yeehaa.io",
          results: [
            {
              address: "@yeehaa.io/post/tea",
              title: "Tea Ceremonies",
              excerpt: "Steep it",
              url: "https://yeehaa.io/essays/tea",
              score: 0.9,
            },
          ],
        },
        { brain: "rizom.ai", results: [] },
      ],
      notAnswering: [],
      busy: [],
    });
    // Only the words typed, and how many.
    expect(deps.asked).toEqual([
      { brain: "yeehaa.io", query: "tea", limit: 5 },
      { brain: "rizom.ai", query: "tea", limit: 5 },
    ]);
  });

  it("names a brain slow to answer, or one that failed, as not answering", async () => {
    const answer = await searchAcrossBrains(
      network({
        "slow.example": "silent",
        "down.example": {
          status: "refused",
          code: "peer_failed",
          error: "down",
        },
        "gone.example": "unavailable",
      }),
      { query: "tea", brains: "all", userPermissionLevel: "trusted" },
    );

    expect(answer).toEqual({
      others: [],
      notAnswering: ["slow.example", "down.example", "gone.example"],
      busy: [],
    });
  });

  it("leaves out silently a brain that does not search or share", async () => {
    const answer = await searchAcrossBrains(
      network({
        "old.example": { status: "not-found" },
        "closed.example": {
          status: "refused",
          code: "not_offered",
          error: "closed",
        },
      }),
      { query: "tea", brains: "all", userPermissionLevel: "trusted" },
    );

    expect(answer).toEqual({ others: [], notAnswering: [], busy: [] });
  });

  it("names a busy brain, and does not ask it again until its time is up", async () => {
    const clock = { now: 0 };
    const deps = network(
      {
        "busy.example": {
          status: "refused",
          code: "busy",
          error: "busy",
          retryAfterSeconds: 600,
        },
      },
      clock,
    );
    const request: Parameters<typeof searchAcrossBrains>[1] = {
      query: "tea",
      brains: "all",
      userPermissionLevel: "trusted",
    };

    expect((await searchAcrossBrains(deps, request)).busy).toEqual([
      "busy.example",
    ]);
    clock.now = 599_000;
    expect((await searchAcrossBrains(deps, request)).busy).toEqual([
      "busy.example",
    ]);
    expect(deps.asked).toHaveLength(1);
    clock.now = 600_000;
    await searchAcrossBrains(deps, request);
    expect(deps.asked).toHaveLength(2);
  });

  it("asks only the connected brains named, and for a person below trusted only what anyone may see", async () => {
    const deps = network({
      "yeehaa.io": { status: "found", results: [] },
      "rizom.ai": { status: "found", results: [] },
    });

    await searchAcrossBrains(deps, {
      query: "tea",
      brains: ["Yeehaa.io", "stranger.example"],
      userPermissionLevel: "public",
    });

    expect(deps.asked).toEqual([
      { brain: "yeehaa.io", query: "tea", publicOnly: true },
    ]);
  });
});

describe("searching the connected brains by meaning", () => {
  const request: Parameters<typeof searchAcrossBrains>[1] = {
    query: "tea ceremonies",
    brains: "all",
    userPermissionLevel: "trusted",
  };

  it("embeds exactly the words sent, once for all the brains asked, and sends the vector beside them", async () => {
    const deps = network(
      {
        "yeehaa.io": { status: "found", results: [] },
        "rizom.ai": { status: "found", results: [] },
      },
      { now: 0 },
      async () => meaning,
    );

    await searchAcrossBrains(deps, request);

    expect(deps.embedded).toEqual(["tea ceremonies"]);
    expect(deps.asked).toEqual([
      { brain: "yeehaa.io", query: "tea ceremonies", vector: meaning },
      { brain: "rizom.ai", query: "tea ceremonies", vector: meaning },
    ]);
  });

  it("embeds nothing when no brain will be asked", async () => {
    const clock = { now: 0 };
    const none = network({}, clock, async () => meaning);
    await searchAcrossBrains(none, request);
    expect(none.embedded).toEqual([]);

    const busy = network(
      {
        "busy.example": {
          status: "refused",
          code: "busy",
          error: "busy",
          retryAfterSeconds: 600,
        },
      },
      clock,
      async () => meaning,
    );
    await searchAcrossBrains(busy, request);
    await searchAcrossBrains(busy, request);
    expect(busy.embedded).toEqual(["tea ceremonies"]);
  });

  it("sends the words alone when embedding fails, is slow, or the brain indexes no meaning", async () => {
    type Embed = EntrySearchAcrossDeps["embed"];
    const failing: Embed = async () => {
      throw new Error("provider down");
    };
    const slow: Embed = () => new Promise(() => {});
    const meaningless: Embed = async () => undefined;
    const outcomes: Embed[] = [failing, slow, meaningless];
    const asked = await Promise.all(
      outcomes.map(async (embed) => {
        const deps = network(
          { "yeehaa.io": { status: "found", results: [tea] } },
          { now: 0 },
          embed,
        );
        const answer = await searchAcrossBrains(deps, request);
        expect(answer.others).toHaveLength(1);
        return deps.asked;
      }),
    );

    expect(asked).toEqual(
      outcomes.map(() => [{ brain: "yeehaa.io", query: "tea ceremonies" }]),
    );
  });
});

describe("searching across brains, as the brain answers it", () => {
  it("asks each approved brain it keeps and has not archived, through A2A", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    const service = harness.getEntityService();
    const approvals = contactApprovalStore(
      harness.getMockShell().getRuntimeState(),
    );
    const saved: Array<[string, "approved" | "archived" | "discovered"]> = [
      ["yeehaa.io", "approved"],
      ["old.example", "archived"],
      ["new.example", "discovered"],
    ];
    for (const [id, status] of saved) {
      await service.createEntity({
        entity: createTestAgent({
          id,
          name: id,
          url: `https://${id}/a2a`,
          status,
        }),
      });
    }
    await approvals.set("yeehaa.io", { approvedAt: "2026-12-07" });
    await approvals.set("old.example", { approvedAt: "2026-12-07" });
    const embedded: string[] = [];
    service.embedSearchQuery = async (query): Promise<EntrySearchVector> => {
      embedded.push(query);
      return meaning;
    };
    const asked: unknown[] = [];
    harness.subscribe<{ brain: string }, unknown>(
      a2aEntrySearchContract.name,
      async (message) => {
        asked.push(message.payload);
        return { success: true, data: { status: "found", results: [tea] } };
      },
    );

    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: entrySearchAcrossBrainsContract.name,
        payload: {
          query: "tea",
          brains: "all",
          userPermissionLevel: "admin",
        },
        sender: "webdav",
      });

    expect(response).toMatchObject({
      success: true,
      data: {
        others: [
          {
            brain: "yeehaa.io",
            results: [{ address: "@yeehaa.io/post/tea" }],
          },
        ],
        notAnswering: [],
        busy: [],
      },
    });
    // The vector of exactly the words sent, made by this brain's search.
    expect(embedded).toEqual(["tea"]);
    expect(asked).toEqual([
      { brain: "yeehaa.io", query: "tea", vector: meaning },
    ]);
  });
});
