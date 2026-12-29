import { describe, expect, it } from "bun:test";
import { generateText, stepCountIs, tool } from "ai";
import { z } from "@brains/utils/zod";
import { MockLanguageModelV3 } from "ai/test";
import { countTokens } from "gpt-tokenizer/encoding/o200k_base";
import { completedTools, measureTurn } from "../src/turn-meter";

type ModelResponse = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

/** A model that answers with `text` and reports a usage of its own. */
function model(text: string, priced = false): MockLanguageModelV3 {
  return new MockLanguageModelV3({
    ...(priced && { provider: "openai.responses", modelId: "gpt-6-luna" }),
    doGenerate: async (): Promise<ModelResponse> => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 900, noCache: 900, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 90, text: 90, reasoning: 0 },
      },
      warnings: [],
    }),
  });
}

describe("measureTurn", () => {
  it("credits only uniquely paired calls and results from the same step", () => {
    const scan = { toolName: "scan", toolCallId: "one" };
    const other = { toolName: "other", toolCallId: "one" };
    expect(completedTools([scan], [scan])).toEqual(["scan"]);
    expect(completedTools([], [scan])).toEqual([]);
    expect(completedTools([scan], [other])).toEqual([]);
    expect(completedTools([scan], [{ ...scan, toolCallId: "two" }])).toEqual(
      [],
    );
    expect(completedTools([scan, other], [scan])).toEqual([]);
    expect(completedTools([scan], [scan, scan])).toEqual([]);
  });

  it("records completed results only for later steps of the same generation", async () => {
    const operation = tool({
      inputSchema: z.strictObject({}),
      execute: async (_, { toolCallId }) => {
        if (toolCallId === "scan-2") throw new Error("retry failed");
        return { success: false, error: "refused" };
      },
    });
    async function run(steps: string[][]): Promise<void> {
      let index = 0;
      await generateText({
        prompt: "Do the work",
        tools: { scan: operation, report: operation },
        stopWhen: stepCountIs(steps.length),
        model: new MockLanguageModelV3({
          doGenerate: async (): Promise<ModelResponse> => ({
            content: (steps[index++] ?? []).map((toolName) => ({
              type: "tool-call",
              toolName,
              toolCallId: `${toolName}-${index}`,
              input: "{}",
            })),
            finishReason: { unified: "tool-calls", raw: "tool-calls" },
            usage: {
              inputTokens: {
                total: 1,
                noCache: 1,
                cacheRead: 0,
                cacheWrite: 0,
              },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
            warnings: [],
          }),
        }),
      });
    }
    const turn = await measureTurn(async () => {
      await run([["scan"], ["report"]]);
      await run([["scan"], ["scan", "report"], ["report"]]);
      await run([["scan", "report"]]);
    });
    expect(turn.toolOrder).toEqual([
      { toolName: "scan", priorResults: [] },
      { toolName: "report", priorResults: ["scan"] },
      // An earlier scan doesn't make an overlapping refresh safe to report.
      { toolName: "scan", priorResults: [] },
      { toolName: "scan", priorResults: [] },
      { toolName: "report", priorResults: [] },
      // The failed retry cannot leave the original scan as evidence either.
      { toolName: "report", priorResults: [] },
      { toolName: "scan", priorResults: [] },
      { toolName: "report", priorResults: [] },
    ]);
  });

  it("counts the turn's model calls with the reference tokenizer, not the model's usage", async () => {
    const { value, calls, referenceTokens } = await measureTurn(async () => {
      const result = await generateText({
        model: model("hello world"),
        prompt: "hello world",
      });
      return result.text;
    });

    expect(value).toBe("hello world");
    expect(calls).toBe(1);
    expect(referenceTokens).toBe(4);
  });

  it("records initial and follow-up input separately; never prices an unknown provider as free", async () => {
    const turn = await measureTurn(async () => {
      await generateText({ model: model("ok", true), prompt: "hello world" });
      await generateText({ model: model("ok"), prompt: "again" });
    });
    expect(turn.modelCalls).toHaveLength(2);
    expect(turn.modelCalls[0]).toEqual({
      modelId: "gpt-6-luna",
      inputReferenceTokens: 2,
      inputTokens: 900,
      outputTokens: 90,
      cacheReadTokens: 0,
      estimatedMicroUsd: 135,
    });
    expect(turn.modelCalls[1]?.inputReferenceTokens).toBe(1);
    expect(turn.modelCalls[1]?.estimatedMicroUsd).toBeUndefined();
  });

  it("adds every call the turn makes", async () => {
    const { calls, referenceTokens } = await measureTurn(async () => {
      await generateText({ model: model("hello world"), prompt: "one" });
      await generateText({ model: model("hello world"), prompt: "two" });
    });

    expect(calls).toBe(2);
    expect(referenceTokens).toBe(
      countTokens("one") + countTokens("two") + 2 * 2,
    );
  });

  it("leaves out calls made outside the turn while it runs", async () => {
    const background = generateText({
      model: model("a reply that is not the turn's own"),
      prompt: "a background derivation outside the turn",
    });
    const turn = measureTurn(async () => {
      await generateText({ model: model("hello world"), prompt: "hi" });
    });
    const [{ calls, referenceTokens }] = await Promise.all([turn, background]);

    expect(calls).toBe(1);
    expect(referenceTokens).toBe(countTokens("hi") + 2);
  });

  it("reports no calls for a turn that made none", async () => {
    const { calls, referenceTokens } = await measureTurn(async () => "done");

    expect(calls).toBe(0);
    expect(referenceTokens).toBe(0);
  });
});
