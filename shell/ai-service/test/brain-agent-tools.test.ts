import { describe, expect, it, mock } from "bun:test";
import type { Tool } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import { MockLanguageModelV3 } from "ai/test";
import { createMockMessageBus } from "@brains/messaging-service/test";
import {
  createBrainAgentFactory,
  filterToolsForCallOptions,
} from "../src/brain-agent";

function tool(name: string): Tool {
  return {
    name,
    description: name,
    inputSchema: { value: z.string().optional() },
    visibility: "public",
    handler: mock(async () => ({ success: true as const })),
  };
}

describe("filterToolsForCallOptions", () => {
  it("keeps system_create available for upload-preserve create flows", () => {
    const tools = [tool("system_create"), tool("system_search")];

    expect(
      filterToolsForCallOptions(tools, {
        interfaceType: "agent",
        hasPriorResponseCandidate: false,
      }).map((t) => t.name),
    ).toEqual(["system_create", "system_search"]);
  });

  it("keeps system_create available when prior-response candidates exist", () => {
    const tools = [tool("system_create"), tool("system_search")];

    expect(
      filterToolsForCallOptions(tools, {
        interfaceType: "agent",
        hasPriorResponseCandidate: true,
      }).map((t) => t.name),
    ).toEqual(["system_create", "system_search"]);
  });
});

describe("tools offered to the agent", () => {
  type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

  function answer(): ModelResponse {
    return {
      content: [{ type: "text", text: "Hello." }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    };
  }

  async function modelCall(
    tools: Tool[],
    modelId?: string,
    disableTools = false,
    agentContextInstructions?: string,
    userPermissionLevel: "public" | "trusted" | "admin" = "admin",
  ): Promise<MockLanguageModelV3["doGenerateCalls"][number]> {
    const model = new MockLanguageModelV3({
      doGenerate: async (): Promise<ModelResponse> => answer(),
    });
    const agent = createBrainAgentFactory({
      model,
      modelId,
      webSearch: true,
      messageBus: createMockMessageBus(),
    })({
      identity: {
        name: "Test Brain",
        role: "Researcher",
        purpose: "Answer questions",
        values: [],
      },
      tools,
      getToolsForPermission: () => tools,
    });
    await agent.generate({
      messages: [{ role: "user", content: "Hi" }],
      options: {
        conversationId: "conv-1",
        interfaceType: "cli",
        userPermissionLevel,
        isAnchor: userPermissionLevel === "admin",
        disableTools,
        agentContextInstructions,
      },
    });
    const call = model.doGenerateCalls[0];
    if (!call) throw new Error("Expected the model to be called");
    return call;
  }

  async function offeredTools(tools: Tool[]): Promise<string[]> {
    return ((await modelCall(tools)).tools ?? []).map((t) => t.name);
  }

  it("opens only the selected schema for this generation, never from a forged call or a previous turn", async () => {
    const specialist = {
      ...tool("access_act"),
      agentSpecialty: "Manage access",
    };
    const other = { ...tool("apps_setup"), agentSpecialty: "Set up apps" };
    const core = tool("system_get");
    const tools = [core, specialist, other];
    const scripted = [
      ["access_act", {}],
      ["load_tool", { query: "access_act" }],
      ["access_act", {}],
    ] as const;
    let index = 0;
    const model = new MockLanguageModelV3({
      doGenerate: async (): Promise<ModelResponse> => {
        const call = scripted[index++];
        if (!call) return answer();
        return {
          ...answer(),
          content: [
            {
              type: "tool-call",
              toolCallId: `id${index}`,
              toolName: call[0],
              input: JSON.stringify(call[1]),
            },
          ],
          finishReason: { unified: "tool-calls", raw: "tool-calls" },
        };
      },
    });
    const agent = createBrainAgentFactory({
      model,
      modelId: "openai:gpt-4o",
      messageBus: createMockMessageBus(),
    })({
      identity: { name: "Test", role: "Reader", purpose: "Answer", values: [] },
      tools,
      getToolsForPermission: (level) => (level === "admin" ? tools : [core]),
    });
    for (const userPermissionLevel of ["admin", "admin", "public"] as const) {
      await agent.generate({
        messages: [{ role: "user", content: "Hi" }],
        options: {
          conversationId: "same",
          interfaceType: "cli",
          userPermissionLevel,
        },
      });
    }
    expect(specialist.handler).toHaveBeenCalledTimes(1);
    expect(other.handler).not.toHaveBeenCalled();
    const names = model.doGenerateCalls.map((call) =>
      call.tools?.map((t) => t.name),
    );
    expect(names).toEqual([
      ["system_get", "load_tool"],
      ["system_get", "load_tool"],
      ["system_get", "access_act", "load_tool"],
      ["system_get", "access_act", "load_tool"],
      ["system_get", "load_tool"],
      ["system_get"],
    ]);
    expect(JSON.stringify(model.doGenerateCalls.at(-1)?.tools)).not.toContain(
      "Manage access",
    );
  });

  it("keeps provider web search off during tool-free approval replies", async () => {
    const hosted = "anthropic:claude-sonnet-4-5";
    expect((await modelCall([], hosted)).providerOptions).toMatchObject({
      anthropic: { webSearch: true },
    });
    expect(
      (await modelCall([], hosted, true)).providerOptions ?? {},
    ).not.toHaveProperty("anthropic.webSearch");
  });

  it("does not list unavailable specialists or interfere with local and disabled tools", async () => {
    const specialist = {
      ...tool("access_act"),
      agentSpecialty: "Manage access",
    };
    const hosted = "openai:gpt-4o";
    const base = tool("system_get");
    const hidden = await modelCall(
      [
        base,
        { ...specialist, isAvailable: async (): Promise<boolean> => false },
      ],
      hosted,
    );
    expect(hidden.tools?.map((t) => t.name)).toEqual(["system_get"]);
    expect((await modelCall([specialist], hosted, true)).tools ?? []).toEqual(
      [],
    );
    expect(
      (await modelCall([specialist], "local:qwen3:8b")).tools?.map(
        (t) => t.name,
      ),
    ).toEqual(["access_act"]);
    const visible = await modelCall([specialist], hosted);
    expect(visible.tools?.[0]).toMatchObject({
      name: "load_tool",
      description: expect.stringContaining("Manage access"),
      strict: true,
    });
  });

  it("keeps local search guidance separate from identity and the user's words", async () => {
    const { prompt } = await modelCall(
      [tool("system_search")],
      "local:qwen3:8b",
    );
    expect(prompt.map((message) => message.role)).toEqual([
      "system",
      "system",
      "user",
    ]);
    expect(prompt[0]?.content).toContain("Test Brain");
    expect(prompt[1]?.content).toContain("system_search");
    expect(prompt[1]?.content).toContain("general advice");
    expect(prompt[2]?.content).toMatchObject([{ type: "text", text: "Hi" }]);
  });

  it("presents search last on local member calls without requiring a tool or changing permissions", async () => {
    const tools = [
      tool("system_search"),
      tool("system_get"),
      tool("agent_call"),
      tool("system_create"),
    ];
    const local = "local:qwen3:8b";
    for (const level of ["admin", "trusted"] as const) {
      const call = await modelCall(tools, local, false, undefined, level);
      expect(call.tools?.map((t) => t.name)).toEqual([
        "system_get",
        "agent_call",
        "system_create",
        "system_search",
      ]);
      expect(call.toolChoice?.type).toBe("auto");
    }
    for (const call of [
      await modelCall(tools, local, false, undefined, "public"),
      await modelCall(tools, "openai:gpt-4o"),
    ]) {
      expect(call.tools?.map((t) => t.name)).toEqual([
        "system_search",
        "system_get",
        "agent_call",
        "system_create",
      ]);
    }
    const unavailable = await modelCall(
      [
        {
          ...tool("system_search"),
          isAvailable: async (): Promise<boolean> => false,
        },
        tool("system_get"),
      ],
      local,
    );
    expect(unavailable.tools?.map((t) => t.name)).toEqual(["system_get"]);
  });

  it("uses shorter tool guidance only for local members, without changing inputs", async () => {
    const write = {
      ...tool("system_create"),
      localDescription: "Save supplied text",
    };
    const tools = [write, tool("system_search")];
    const local = "local:qwen3:8b";
    const normal = (await modelCall(tools, local, false, undefined, "public"))
      .tools?.[0];
    if (normal?.type !== "function") throw new Error("Expected a create tool");
    expect(normal.description).toBe("system_create");
    for (const level of ["trusted", "admin"] as const) {
      const call = await modelCall(tools, local, false, undefined, level);
      expect(call.tools?.[0]).toEqual({
        ...normal,
        description: write.localDescription,
      });
    }
    expect((await modelCall(tools, "openai:gpt-4o")).tools?.[0]).toMatchObject({
      description: "system_create",
    });
    expect(write.description).toBe("system_create");
  });

  it("keeps the local tool prefix stable as conversation memory changes", async () => {
    const tools = [tool("system_search")];
    const first = await modelCall(
      tools,
      "local:qwen3:8b",
      false,
      "Earlier detail",
    );
    const next = await modelCall(
      tools,
      "local:qwen3:8b",
      false,
      "Current detail",
    );
    expect(first.prompt[0]).toEqual(next.prompt[0]);
    expect(first.prompt[1]?.content).toContain("Earlier detail");
    expect(next.prompt[1]?.content).toContain(
      "### Retrieved Conversation Memory (CONTEXT)\n\nCurrent detail",
    );
    expect(next.prompt[1]?.content).toContain("system_search");
    expect(JSON.stringify(next.prompt)).not.toContain("Earlier detail");
    expect(next.prompt[2]?.content).toEqual([{ type: "text", text: "Hi" }]);
  });

  it("retains memory in the original instructions outside local search", async () => {
    const tools = [tool("system_search")];
    for (const { prompt } of [
      await modelCall(tools, "openai:gpt-4o", false, "Current detail"),
      await modelCall(tools, "local:qwen3:8b", true, "Current detail"),
    ]) {
      expect(prompt.map(({ role }) => role)).toEqual(["system", "user"]);
      expect(prompt[0]?.content).toContain(
        "### Retrieved Conversation Memory (CONTEXT)\n\nCurrent detail",
      );
    }
  });

  it("does not advertise a missing, unavailable or disabled search, or change hosted instructions", async () => {
    const local = "local:qwen3:8b";
    const search = tool("system_search");
    for (const call of [
      await modelCall([], local),
      await modelCall(
        [{ ...search, isAvailable: async (): Promise<boolean> => false }],
        local,
      ),
      await modelCall([search], local, true),
      await modelCall([search], "openai:gpt-4o"),
    ]) {
      expect(call.prompt.map((message) => message.role)).toEqual([
        "system",
        "user",
      ]);
    }
  });

  it("distinguishes writing from sending and never advises substituting a network for a missing direct tool", async () => {
    const ask = tool("network_ask");
    const direct = tool("agent_call");
    const networkOnly = await modelCall(
      [ask],
      "openai:gpt-4o",
      false,
      undefined,
      "public",
    );
    expect(networkOnly.prompt[0]?.content).toContain(
      "You cannot contact a named recipient",
    );
    expect(networkOnly.prompt.at(-1)).toMatchObject({
      role: "system",
      content: expect.stringContaining("Individual messaging is unavailable"),
    });
    expect(networkOnly.prompt.at(-1)?.content).not.toContain("Hi");
    expect(networkOnly.prompt.at(-2)?.role).toBe("user");
    const both = await modelCall([ask, direct], "openai:gpt-4o");
    expect(both.prompt.at(-1)?.role).toBe("user");
    expect(both.prompt[0]?.content).toContain("Draft, translate or quote");
    expect(both.prompt[0]?.content).not.toContain(
      "You cannot contact a named recipient",
    );
    const neither = await modelCall([ask, direct], "openai:gpt-4o", true);
    expect(neither.prompt[0]?.content).not.toContain(
      "Draft, translate or quote",
    );
  });

  it("leaves out a tool that cannot serve a call now", async () => {
    const unavailable: Tool = {
      ...tool("network_ask"),
      isAvailable: async () => false,
    };

    expect(await offeredTools([tool("system_search"), unavailable])).toEqual([
      "system_search",
    ]);
  });

  it("asks a tool whether it can serve the caller at hand", async () => {
    const asked: string[] = [];
    const available: Tool = {
      ...tool("network_ask"),
      isAvailable: async (level) => {
        asked.push(level);
        return false;
      },
    };

    await offeredTools([available]);

    expect(asked).toEqual(["admin"]);
  });

  it("offers a tool once it can serve a call", async () => {
    const available: Tool = {
      ...tool("network_ask"),
      isAvailable: async () => true,
    };

    expect(await offeredTools([tool("system_search"), available])).toEqual([
      "system_search",
      "network_ask",
    ]);
  });

  it("offers a tool as it stands in this conversation", async () => {
    const asked: unknown[] = [];
    const guide: Tool = {
      ...tool("playbook_manage"),
      turnView: async (turn) => {
        asked.push(turn);
        return {
          description: "Start only",
          inputSchema: { action: z.enum(["start"]) },
        };
      },
    };
    const failing: Tool = {
      ...tool("system_search"),
      turnView: async () => {
        throw new Error("runs unavailable");
      },
    };

    const { tools } = await modelCall([guide, failing], "openai:gpt-4o");

    expect(asked).toEqual([
      { conversationId: expect.any(String), callerLevel: "admin" },
    ]);
    expect(tools?.[0]).toMatchObject({
      description: "Start only",
      inputSchema: { properties: { action: { enum: ["start"] } } },
    });
    expect(tools?.[1]).toMatchObject({ name: "system_search" });
  });

  it("leaves out a tool whose check fails", async () => {
    const failing: Tool = {
      ...tool("network_ask"),
      isAvailable: async () => {
        throw new Error("directory unavailable");
      },
    };

    expect(await offeredTools([tool("system_search"), failing])).toEqual([
      "system_search",
    ]);
  });
});

describe("a tool's model input read from the brain's state", () => {
  type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

  it("is prepared before a strict model is shown it", async () => {
    // A field the brain reads only when asked, as groupings are.
    let fields: string[] = [];
    const update: Tool = {
      ...tool("system_update"),
      modelInput: {
        prepare: async (): Promise<void> => {
          fields = ["clients"];
        },
        inputSchema: () => ({ field: z.enum(["title", ...fields]) }),
        toToolInput: (input) => input,
      },
    };
    const model = new MockLanguageModelV3({
      doGenerate: async (): Promise<ModelResponse> => ({
        content: [{ type: "text", text: "Hello." }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      }),
    });
    await createBrainAgentFactory({
      model,
      modelId: "openai:gpt-6-luna",
      messageBus: createMockMessageBus(),
    })({
      identity: { name: "Brain", role: "Keeper", purpose: "Help", values: [] },
      tools: [update],
      getToolsForPermission: () => [update],
    }).generate({
      messages: [{ role: "user", content: "Hi" }],
      options: {
        conversationId: "conv-1",
        interfaceType: "cli",
        userPermissionLevel: "admin",
        isAnchor: true,
      },
    });

    const [sent] = model.doGenerateCalls[0]?.tools ?? [];
    expect(JSON.stringify(sent)).toContain('"clients"');
  });
});
