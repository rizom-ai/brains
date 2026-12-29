import { describe, expect, it, mock } from "bun:test";
import type { Tool, ToolResponse } from "@brains/mcp-service";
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

  it.each([
    [
      "completed action",
      { success: true, data: { updated: 2 } },
      true,
      true,
      6,
    ],
    ["short loop", { success: true, data: { updated: 2 } }, true, false, 4],
    [
      "policy denial",
      { success: false, code: "permission_denied", error: "Admin only" },
      false,
      true,
      6,
    ],
    ["ordinary read", { success: true, data: { updated: 2 } }, false, false, 6],
    ["input error", { success: false, error: "Supply an id" }, true, false, 6],
    [
      "untyped failure",
      { success: false, error: "permission_denied" },
      false,
      false,
      6,
    ],
  ] as const)(
    "offers a compact reply only for a final result: %s",
    async (_, output, receipt, compact, stepLimit) => {
      const first = {
        ...tool("action"),
        agentReceipt: receipt ? ("success" as const) : ("denial" as const),
        handler: mock(async () => output),
      };
      const other = tool("read");
      const search = tool("system_search");
      const direct = tool("agent_call");
      const standing = tool("agent_set_standing");
      const hidden = tool("unavailable");
      const specialist = {
        ...tool("apps_setup"),
        agentSpecialty: "Set up apps",
      };
      const scripted = ["action", "load_tool", "apps_setup"];
      let single = false;
      let index = 0;
      const model = new MockLanguageModelV3({
        doGenerate: async (): Promise<ModelResponse> => {
          const name = scripted[index++];
          if (!name) return answer();
          return {
            ...answer(),
            content: [
              {
                type: "tool-call",
                toolCallId: `call${index}`,
                toolName: name,
                input:
                  name === "load_tool"
                    ? JSON.stringify({ query: "apps_setup" })
                    : name === "action" && stepLimit >= 5
                      ? JSON.stringify({ onlyTask: single })
                      : "{}",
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
        identity: {
          name: "Test",
          role: "Reader",
          purpose: "Answer",
          values: [],
        },
        stepLimit,
        tools: [first, other, search, direct, standing, specialist, hidden],
        getToolsForPermission: () => [
          first,
          other,
          ...(receipt ? [standing] : [search, direct]),
          specialist,
        ],
      });
      const response = await agent.generate({
        messages: [
          { role: "user", content: "Do the task, then set up the app." },
        ],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "trusted",
        },
      });
      // Peer guidance distinguishes unavailable capabilities from available
      // ones. Never hide an authorized one or add a missing one.
      const available = receipt
        ? ["agent_set_standing"]
        : ["system_search", "agent_call"];
      const full = ["action", "read", ...available, "load_tool"];
      const loaded = [
        "action",
        "read",
        ...available,
        "apps_setup",
        "load_tool",
      ];
      const followUp = [...available, "load_tool"];
      const calls = model.doGenerateCalls;
      const opening = JSON.stringify(calls[0]?.tools);
      if (stepLimit >= 5) {
        expect(opening).toContain("onlyTask");
        expect(opening).toContain(
          "True for one task even if approval is needed",
        );
        expect(opening).toContain(
          "False if any other work was requested, even conditionally",
        );
      } else {
        expect(opening).not.toContain("onlyTask");
      }
      expect(calls.map((call) => call.tools?.map((t) => t.name))).toEqual([
        full,
        full,
        loaded,
        // The last step a turn has is kept for its answer.
        stepLimit === 4 ? undefined : loaded,
      ]);
      expect(response.text).toBe("Hello.");
      expect(JSON.stringify(calls[1]?.tools)).not.toContain("unavailable");
      expect(first.handler).toHaveBeenCalledTimes(1);
      expect(other.handler).not.toHaveBeenCalled();
      expect(specialist.handler).toHaveBeenCalledTimes(1);
      expect(hidden.handler).not.toHaveBeenCalled();

      // A new request starts with the ordinary tools and can finish in
      // two steps without reloading anything or replaying the action.
      index = 0;
      single = true;
      scripted.length = 1;
      const start = calls.length;
      const reply = await agent.generate({
        messages: [{ role: "user", content: "Just do the task." }],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "trusted",
        },
      });
      expect(reply.text).toBe("Hello.");
      expect(
        calls.slice(start).map((call) => call.tools?.map((t) => t.name)),
      ).toEqual([full, compact ? followUp : full]);
      expect(first.handler).toHaveBeenCalledTimes(2);
      expect(
        first.handler.mock.calls.map((args: unknown[]) => args[0]),
      ).toEqual([{}, {}]);
      expect(specialist.handler).toHaveBeenCalledTimes(1);

      if (!compact) return;
      // Local lookups and specialist loading must not cost an extra call.
      scripted.push(
        ...(receipt ? ["load_tool", "apps_setup"] : ["system_search"]),
      );
      index = 0;
      const from = calls.length;
      const additional = await agent.generate({
        messages: [{ role: "user", content: "Then do the additional work." }],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "trusted",
        },
      });
      expect(additional.text).toBe("Hello.");
      expect(
        calls.slice(from).map((call) => call.tools?.map((t) => t.name)),
      ).toEqual(
        receipt ? [full, followUp, loaded, loaded] : [full, followUp, full],
      );
      const guidance = "Report the denied action separately";
      expect(JSON.stringify(calls.at(-1)?.prompt)).not.toContain(guidance);
      expect(JSON.stringify(calls[from]?.prompt)).not.toContain(guidance);
      expect(search.handler).toHaveBeenCalledTimes(receipt ? 0 : 1);
      expect(specialist.handler).toHaveBeenCalledTimes(receipt ? 2 : 1);
      expect(first.handler).toHaveBeenCalledTimes(3);
      expect(hidden.handler).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "checks the prepared projection for an onlyTask collision: %s",
    async (collision) => {
      let prepared = false;
      const action: Tool = {
        ...tool("action"),
        agentReceipt: "success",
        modelInput: {
          prepare: async () => {
            await Promise.resolve();
            prepared = true;
          },
          // The SDK's construction-time catalog has the opposite shape.
          // Only the prepared projection may decide who owns onlyTask.
          inputSchema: () =>
            prepared === collision
              ? { onlyTask: z.string() }
              : { label: z.string() },
          toToolInput: (input) => {
            expect(Object.keys(input)).toEqual([
              collision ? "onlyTask" : "label",
            ]);
            return { value: input[collision ? "onlyTask" : "label"] };
          },
        },
      };
      const tools = [action, tool("read")];
      let first = true;
      const model = new MockLanguageModelV3({
        doGenerate: async (): Promise<ModelResponse> => {
          if (!first) return answer();
          first = false;
          return {
            ...answer(),
            content: [
              {
                type: "tool-call",
                toolCallId: "first",
                toolName: action.name,
                input: JSON.stringify(
                  collision
                    ? { onlyTask: "plan" }
                    : { label: "plan", onlyTask: true },
                ),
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
        identity: {
          name: "Test",
          role: "Reader",
          purpose: "Answer",
          values: [],
        },
        tools,
        getToolsForPermission: () => tools,
      });
      await agent.generate({
        messages: [{ role: "user", content: "Do the task." }],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "admin",
        },
      });
      expect(action.handler).toHaveBeenCalledWith(
        { value: "plan" },
        expect.anything(),
      );
      expect(model.doGenerateCalls[1]?.tools?.map((t) => t.name) ?? []).toEqual(
        collision ? ["action", "read"] : [],
      );
    },
  );

  it.each([5, 6])(
    "keeps room to report a scan, read and specialist action in %i steps",
    async (stepLimit) => {
      const scan = {
        ...tool("agent_scan_directories"),
        agentReceipt: "success" as const,
      };
      const read = tool("read");
      const setup = { ...tool("apps_setup"), agentSpecialty: "Set up apps" };
      const tools = [scan, read, setup];
      const pending = [
        scan.name,
        read.name,
        ...(stepLimit === 6 ? [read.name] : []),
        "load_tool",
        setup.name,
      ];
      let id = 0;
      const model = new MockLanguageModelV3({
        doGenerate: async (options): Promise<ModelResponse> => {
          const available = options.tools?.map((t) => t.name) ?? [];
          const name = pending.shift();
          if (!name) return answer();
          expect(available).toContain(name);
          return {
            ...answer(),
            content: [
              {
                type: "tool-call",
                toolCallId: `call${++id}`,
                toolName: name,
                input:
                  name === "load_tool"
                    ? JSON.stringify({ query: setup.name })
                    : name === read.name
                      ? JSON.stringify({ value: `record-${id}` })
                      : "{}",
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
        identity: {
          name: "Test",
          role: "Reader",
          purpose: "Answer",
          values: [],
        },
        stepLimit,
        tools,
        getToolsForPermission: () => tools,
      });
      const response = await agent.generate({
        messages: [
          {
            role: "user",
            content:
              "Scan, read the plan, then set up its app and report back.",
          },
        ],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "admin",
        },
      });
      expect(scan.handler).toHaveBeenCalledTimes(1);
      expect(read.handler).toHaveBeenCalledTimes(stepLimit - 4);
      expect(setup.handler).toHaveBeenCalledTimes(1);
      expect(response.text).toBe("Hello.");
      expect(model.doGenerateCalls).toHaveLength(stepLimit);
    },
  );

  it.each([
    ["agent_connect", "agent", "single", true],
    ["agent_connect", "note", "single", false],
    ["system_create", "agent", "single", false],
    ["agent_connect", "agent", "failed", false],
    ["agent_connect", "agent", "repeat", false],
    ["agent_connect", "agent", "after-note", false],
  ] as const)(
    "limits directory reminders after denied %s to one successful lookup: %s (%s)",
    async (action, entityType, scenario, remind) => {
      const reads = new Set<string>();
      const tools: Tool[] = [
        {
          ...tool(action),
          handler: async () => ({
            success: false,
            code: "permission_denied",
            error: "Admin only",
          }),
        },
        {
          ...tool("system_search"),
          inputSchema: {
            scope: z.object({
              kind: z.literal("type"),
              entityType: z.string(),
            }),
          },
          handler: async (_, context): Promise<ToolResponse> => {
            context.noteGroupRecords?.(["grp_board"]);
            if (scenario === "failed")
              return { success: false, error: "Unavailable" };
            return { success: true, data: { results: [] } };
          },
        },
      ];
      const multiple = scenario === "repeat" || scenario === "after-note";
      const sequence = [action, "system_search"];
      if (multiple) sequence.push("system_search");
      const model = new MockLanguageModelV3({
        doGenerate: async (): Promise<ModelResponse> => {
          const name = sequence.shift();
          if (!name) return answer();
          const type =
            scenario === "after-note" && sequence.length ? "note" : entityType;
          return {
            ...answer(),
            content: [
              {
                type: "tool-call",
                toolCallId: `${name}-${sequence.length}`,
                toolName: name,
                input:
                  name === action
                    ? "{}"
                    : JSON.stringify({
                        scope: { kind: "type", entityType: type },
                      }),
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
        identity: {
          name: "Test",
          role: "Reader",
          purpose: "Answer",
          values: [],
        },
        tools,
        getToolsForPermission: () => tools,
      });
      await agent.generate({
        messages: [
          { role: "user", content: "Try the save, then look this up." },
        ],
        options: {
          conversationId: "test",
          interfaceType: "cli",
          userPermissionLevel: "trusted",
          groupReads: reads,
        },
      });
      expect([...reads]).toEqual(["grp_board"]);
      expect(model.doGenerateCalls).toHaveLength(multiple ? 4 : 3);
      if (multiple) {
        expect(
          JSON.stringify(model.doGenerateCalls[2]?.prompt).includes(
            "Report the denied action separately",
          ),
        ).toBe(scenario === "repeat");
      }
      const last = model.doGenerateCalls.at(-1)?.prompt ?? [];
      const guidance = last.find(
        (m) =>
          m.role === "system" &&
          m.content.includes("Report the denied action separately"),
      );
      expect(!!guidance).toBe(remind);
      if (remind) {
        expect(guidance?.content).toContain("entity.metadata.name");
        expect(guidance?.content).toContain("Only for an exact name lookup:");
        expect(guidance?.content).toContain(
          "For expertise or broader discovery, follow normal search guidance",
        );
        expect(guidance?.content).toContain("do not lower minScore");
        expect(guidance?.content).toContain("entity.id");
        expect(guidance?.content).toContain("no clear match");
      }
    },
  );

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
