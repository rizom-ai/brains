import { describe, expect, it, mock } from "bun:test";
import {
  spendReserveContract,
  spendSettleContract,
  type AgentResponse,
} from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import { withPublicChatBudget } from "../src/public-chat-budget";

const visitor = { permissionLevel: "public", isAnchor: false } as const;
const answer: AgentResponse = {
  text: "An answer",
  usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
};

function budget(
  reservation: unknown,
  calls: unknown[],
): Pick<InterfaceRuntime, "request"> {
  const service: Pick<InterfaceRuntime, "request"> = {
    request: async (contract, request) => {
      calls.push([contract.name, request]);
      return {
        status: "answered" as const,
        data: contract.response.parse(
          contract.name === spendReserveContract.name
            ? reservation
            : { settled: true },
        ),
      };
    },
  };
  return service;
}

describe("budget for public chat replies", () => {
  it("does not call the agent if spending is refused or unavailable", async () => {
    const run = mock(async () => answer);
    for (const service of [
      budget({ kind: "refused", reason: "month-used" }, []),
      {
        request: async (): Promise<{ status: "unavailable" }> => ({
          status: "unavailable",
        }),
      },
      {
        request: async (): Promise<never> => {
          throw new Error("offline");
        },
      },
    ]) {
      expect(await withPublicChatBudget(service, visitor, run)).toBeNull();
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("does not ask for a budget for owners and granted roles", async () => {
    const calls: unknown[] = [];
    const service = budget({ kind: "refused", reason: "day-used" }, calls);
    for (const user of [
      { permissionLevel: "admin", isAnchor: false },
      { permissionLevel: "trusted", isAnchor: false },
      { permissionLevel: "public", isAnchor: true },
    ] as const) {
      expect(
        await withPublicChatBudget(service, user, async () => answer),
      ).toBe(answer);
    }
    expect(calls).toEqual([]);
  });

  it("reserves before work and settles a token-only reply as unknown, not zero", async () => {
    const calls: unknown[] = [];
    const service = budget({ kind: "reserved", leaseId: "held" }, calls);
    expect(
      await withPublicChatBudget(service, visitor, async () => {
        calls.push("agent");
        return answer;
      }),
    ).toBe(answer);
    expect(calls).toEqual([
      [
        spendReserveContract.name,
        {
          feature: { id: "public-chat", label: "Public chat" },
          quoteMicroUsd: 50_000,
        },
      ],
      "agent",
      [spendSettleContract.name, { leaseId: "held", cost: "unknown" }],
    ]);
  });

  it("passes a measured cost through to the budget when the agent supplies it", async () => {
    const calls: unknown[] = [];
    const service = budget({ kind: "reserved", leaseId: "held" }, calls);
    await withPublicChatBudget(service, visitor, async () => ({
      ...answer,
      guestSettlement: {
        usage: {
          modelCalls: 1,
          inputTokens: 1,
          cachedInputTokens: 0,
          outputTokens: 2,
          reasoningTokens: 0,
          embeddingTokens: 0,
        },
        cost: { state: "known", microUsd: 42, pricing: "test" },
      },
    }));
    expect(calls.at(-1)).toEqual([
      spendSettleContract.name,
      { leaseId: "held", cost: 42 },
    ]);
  });

  it("does not retry an answer if settlement is unavailable", async () => {
    const service: Pick<InterfaceRuntime, "request"> = {
      request: async (contract) => {
        if (contract.name === spendSettleContract.name)
          throw new Error("offline");
        return {
          status: "answered" as const,
          data: contract.response.parse({ kind: "reserved", leaseId: "held" }),
        };
      },
    };
    const run = mock(async () => answer);
    expect(await withPublicChatBudget(service, visitor, run)).toBe(answer);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("settles an interrupted call exactly once without masking its error", async () => {
    const calls: unknown[] = [];
    const service = budget({ kind: "reserved", leaseId: "held" }, calls);
    const failure = new Error("turn failed");
    const outcome = await withPublicChatBudget(service, visitor, async () => {
      throw failure;
    }).catch((error: unknown) => error);
    expect(outcome).toBe(failure);
    expect(calls).toHaveLength(2);
    expect(calls.at(-1)).toEqual([
      spendSettleContract.name,
      { leaseId: "held", cost: "unknown" },
    ]);
  });
});
