import { AsyncLocalStorage } from "node:async_hooks";
import { registerTelemetry } from "ai";
import { openAiGuestPricing } from "@brains/ai-service";
import type { ModelCallMetrics } from "./schemas/evaluation-result";
import { callInputTokens, callOutputTokens } from "./reference-tokens";

/** Only names, never arguments, outputs or provider IDs in the evaluation. */
export interface ToolOrder {
  toolName: string;
  priorResults: string[];
}

/** What a turn's model calls came to, counted by the reference tokenizer. */
export interface TurnMeasure {
  calls: number;
  referenceTokens: number;
  modelCalls: ModelCallMetrics[];
  toolOrder: ToolOrder[];
}

interface MeasuringTurn extends TurnMeasure {
  pending: Map<string, ModelCallMetrics>;
  resultsByGeneration: Map<string, Set<string>>;
}

interface StepTool {
  toolName: string;
  toolCallId: string;
}

/** A delayed, orphaned or ambiguous result is not evidence for this step. */
export function completedTools(
  calls: StepTool[],
  results: StepTool[],
): string[] {
  return results.flatMap(({ toolCallId, toolName }) => {
    const sameId = (entry: StepTool): boolean =>
      entry.toolCallId === toolCallId;
    const matching = calls.filter(sameId);
    return toolCallId &&
      matching.length === 1 &&
      matching[0]?.toolName === toolName &&
      results.filter(sameId).length === 1
      ? [toolName]
      : [];
  });
}

const turns = new AsyncLocalStorage<MeasuringTurn>();
let registered = false;

/**
 * The AI SDK reports every model call to globally registered telemetry,
 * the brain's own bundled copy included; a call counts toward the turn whose
 * scope it runs in, so background work outside the turn stays out.
 */
function ensureRegistered(): void {
  if (registered) return;
  registered = true;
  registerTelemetry({
    onStepEnd: ({ callId, toolCalls, toolResults }) => {
      const turn = turns.getStore();
      if (!turn) return;
      const completed =
        turn.resultsByGeneration.get(callId) ?? new Set<string>();
      // Parallel calls in this step cannot have seen one another's results.
      // A repeated prerequisite in this step supersedes its old result.
      for (const { toolName } of toolCalls) completed.delete(toolName);
      const priorResults = [...completed];
      for (const { toolName } of toolCalls)
        turn.toolOrder.push({ toolName, priorResults });
      for (const toolName of completedTools(toolCalls, toolResults))
        completed.add(toolName);
      turn.resultsByGeneration.set(callId, completed);
    },
    onLanguageModelCallStart: (event) => {
      const turn = turns.getStore();
      if (!turn) return;
      turn.calls += 1;
      const inputReferenceTokens = callInputTokens(event);
      turn.referenceTokens += inputReferenceTokens;
      const call = { modelId: event.modelId, inputReferenceTokens };
      turn.modelCalls.push(call);
      turn.pending.set(event.callId, call);
    },
    onLanguageModelCallEnd: (event) => {
      const turn = turns.getStore();
      if (!turn) return;
      turn.referenceTokens += callOutputTokens(event.content);
      const call = turn.pending.get(event.callId);
      if (!call) return;
      turn.pending.delete(event.callId);
      const { inputTokens, outputTokens, inputTokenDetails } = event.usage;
      const { cacheReadTokens, cacheWriteTokens } = inputTokenDetails;
      call.inputTokens = inputTokens;
      call.outputTokens = outputTokens;
      call.cacheReadTokens = cacheReadTokens;
      if (
        inputTokens === undefined ||
        outputTokens === undefined ||
        !event.provider.startsWith("openai.")
      )
        return;
      const cost = openAiGuestPricing(event.modelId)?.({
        calls: [
          {
            input: inputTokens,
            output: outputTokens,
            cacheRead: cacheReadTokens,
            cacheWrite: cacheWriteTokens,
          },
        ],
      });
      if (cost?.state === "known") call.estimatedMicroUsd = cost.microUsd;
    },
  });
}

/** Runs a turn and counts the model calls it makes. */
export async function measureTurn<T>(
  run: () => Promise<T>,
): Promise<TurnMeasure & { value: T }> {
  ensureRegistered();
  const turn: MeasuringTurn = {
    calls: 0,
    referenceTokens: 0,
    modelCalls: [],
    toolOrder: [],
    resultsByGeneration: new Map(),
    pending: new Map(),
  };
  const value = await turns.run(turn, run);
  return {
    value,
    calls: turn.calls,
    referenceTokens: turn.referenceTokens,
    modelCalls: turn.modelCalls,
    toolOrder: turn.toolOrder,
  };
}
