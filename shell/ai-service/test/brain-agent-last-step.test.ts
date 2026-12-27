import { describe, expect, it } from "bun:test";
import type { Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { z } from "@brains/utils/zod";
import { MockLanguageModelV3 } from "ai/test";
import { createBrainAgentFactory } from "../src/brain-agent";

type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

const usage: ModelResponse["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

/** A model that looks something up for as long as it has a tool. */
function restlessModel(): MockLanguageModelV3 {
  return new MockLanguageModelV3({
    doGenerate: async ({ tools, prompt }): Promise<ModelResponse> =>
      tools?.length
        ? {
            content: [
              {
                type: "tool-call",
                toolCallId: `call-${prompt.length}`,
                toolName: "system_search",
                input: JSON.stringify({ value: "launch" }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage,
            warnings: [],
          }
        : {
            content: [{ type: "text", text: "Start with the posters." }],
            finishReason: { unified: "stop", raw: "stop" },
            usage,
            warnings: [],
          },
  });
}

const search: Tool = {
  name: "system_search",
  description: "Search",
  inputSchema: { value: z.string().optional() },
  visibility: "public",
  handler: async () => ({ success: true as const, data: [] }),
};

describe("the last step of a member's turn", () => {
  it.each(["openai:gpt-6-luna", "local:qwen3:14b"])(
    "is kept for the answer: %s",
    async (modelId) => {
      const model = restlessModel();
      const agent = createBrainAgentFactory({
        model,
        modelId,
        messageBus: createMockMessageBus(),
      })({
        identity: {
          name: "Brain",
          role: "Researcher",
          purpose: "Help",
          values: [],
        },
        stepLimit: 3,
        tools: [search],
        getToolsForPermission: () => [search],
      });
      const result = await agent.generate({
        messages: [{ role: "user", content: "What comes first?" }],
        options: {
          conversationId: "conv-1",
          interfaceType: "web-chat",
          userPermissionLevel: "admin",
          isAnchor: true,
        },
      });

      expect(result.text).toBe("Start with the posters.");
      const [first, second, last] = model.doGenerateCalls;
      const reminder = "last step of this turn";
      for (const call of [first, second]) {
        expect(call?.tools?.length).toBeGreaterThan(0);
        expect(JSON.stringify(call?.prompt)).not.toContain(reminder);
      }
      expect(last?.tools ?? []).toEqual([]);
      expect(JSON.stringify(last?.prompt)).toContain(reminder);
    },
  );
});
