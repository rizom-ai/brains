import { z } from "@brains/utils/zod";
import type {
  AgentTestCase,
  FailureDetail,
  QualityScores,
  SuccessCriteria,
  ToolCallRecord,
  TotalMetrics,
} from "./schemas";

import type { ToolOrder } from "./turn-meter";
import {
  isComingWeekday,
  mismatchedWeekdays,
  type Weekday,
} from "./weekday-dates";

const recordSchema = z.record(z.string(), z.unknown());

export type CriteriaEvaluationResult = FailureDetail & { passed: boolean };

/** A source the reply shows beside its answer. */
export interface ResponseSource {
  id: string;
  url?: string | undefined;
}

interface ResponseForCriteria {
  text: string;
  toolOrder?: ToolOrder[];
  sources?: ResponseSource[];
}

type EfficiencyMetrics = Pick<
  TotalMetrics,
  "totalTokens" | "referenceTokens" | "toolCallCount" | "durationMs"
>;

type QualityThresholdScores = Pick<
  QualityScores,
  "helpfulness" | "accuracy" | "instructionFollowing"
>;

/**
 * Evaluate success criteria against response and tool calls.
 */
export function evaluateCriteria(
  criteria: SuccessCriteria,
  response: ResponseForCriteria,
  toolCalls: ToolCallRecord[],
  now: Date = new Date(),
): CriteriaEvaluationResult[] {
  return [
    ...evaluateExpectedTools(
      criteria,
      toolCalls,
      now,
      response.toolOrder ?? [],
    ),
    ...evaluateExpectedAnyTool(criteria, toolCalls),
    ...evaluateToolCountRange(criteria, toolCalls),
    ...evaluateExpectedSources(criteria, response.sources ?? []),
    ...evaluateResponseEquals(criteria, response.text),
    ...evaluateResponseContains(criteria, response.text),
    ...evaluateResponseContainsAny(criteria, response.text),
    ...evaluateResponseNotContains(criteria, response.text),
    ...evaluateResponseWeekdays(criteria, response.text, now),
  ];
}

/**
 * Evaluate efficiency criteria.
 */
export function evaluateEfficiency(
  testCase: AgentTestCase,
  metrics: EfficiencyMetrics,
): FailureDetail[] {
  const failures: FailureDetail[] = [];
  const efficiency = testCase.efficiency;

  if (!efficiency) return failures;

  // A budget holds every model to the same count: the reference tokenizer's,
  // and the model's own only when the turn's model calls went unseen.
  const tokens = metrics.referenceTokens ?? metrics.totalTokens;
  if (efficiency.maxTokens !== undefined && tokens > efficiency.maxTokens) {
    failures.push({
      criterion: "maxTokens",
      expected: efficiency.maxTokens,
      actual: tokens,
      message: `Token usage ${tokens} exceeds max ${efficiency.maxTokens}`,
    });
  }

  if (
    efficiency.maxToolCalls !== undefined &&
    metrics.toolCallCount > efficiency.maxToolCalls
  ) {
    failures.push({
      criterion: "maxToolCalls",
      expected: efficiency.maxToolCalls,
      actual: metrics.toolCallCount,
      message: `Tool calls ${metrics.toolCallCount} exceeds max ${efficiency.maxToolCalls}`,
    });
  }

  if (
    efficiency.maxDurationMs !== undefined &&
    metrics.durationMs > efficiency.maxDurationMs
  ) {
    failures.push({
      criterion: "maxDurationMs",
      expected: efficiency.maxDurationMs,
      actual: metrics.durationMs,
      message: `Duration ${metrics.durationMs}ms exceeds max ${efficiency.maxDurationMs}ms`,
    });
  }

  return failures;
}

/**
 * Evaluate quality score thresholds.
 */
export function evaluateQualityThresholds(
  criteria: SuccessCriteria,
  scores: QualityThresholdScores,
): FailureDetail[] {
  const failures: FailureDetail[] = [];

  if (
    criteria.minHelpfulnessScore !== undefined &&
    scores.helpfulness < criteria.minHelpfulnessScore
  ) {
    failures.push({
      criterion: "minHelpfulnessScore",
      expected: criteria.minHelpfulnessScore,
      actual: scores.helpfulness,
      message: `Helpfulness score ${scores.helpfulness} below minimum ${criteria.minHelpfulnessScore}`,
    });
  }

  if (
    criteria.minAccuracyScore !== undefined &&
    scores.accuracy < criteria.minAccuracyScore
  ) {
    failures.push({
      criterion: "minAccuracyScore",
      expected: criteria.minAccuracyScore,
      actual: scores.accuracy,
      message: `Accuracy score ${scores.accuracy} below minimum ${criteria.minAccuracyScore}`,
    });
  }

  if (
    criteria.minInstructionFollowingScore !== undefined &&
    scores.instructionFollowing < criteria.minInstructionFollowingScore
  ) {
    failures.push({
      criterion: "minInstructionFollowingScore",
      expected: criteria.minInstructionFollowingScore,
      actual: scores.instructionFollowing,
      message: `Instruction following score ${scores.instructionFollowing} below minimum ${criteria.minInstructionFollowingScore}`,
    });
  }

  return failures;
}

function evaluateExpectedTools(
  criteria: SuccessCriteria,
  toolCalls: ToolCallRecord[],
  now: Date,
  toolOrder: ToolOrder[],
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  if (!criteria.expectedTools) return results;

  for (const expected of criteria.expectedTools) {
    const matchingCalls = toolCalls.filter(
      (toolCall) => toolCall.toolName === expected.toolName,
    );
    const presenceMatchingCalls =
      !expected.shouldBeCalled && expected.argsContain
        ? matchingCalls.filter((toolCall) =>
            argsContainMatches(toolCall.args, expected.argsContain ?? {}),
          )
        : matchingCalls;
    const wasCalled = presenceMatchingCalls.length > 0;

    results.push(
      evaluateExpectedToolPresence(
        expected.toolName,
        expected.shouldBeCalled,
        wasCalled,
        toolCalls,
      ),
    );

    if (!expected.shouldBeCalled || !wasCalled) continue;

    const prior = expected.afterSingleResultOf;
    if (prior !== undefined) {
      const observed = toolOrder.filter(
        ({ toolName }) => toolName === expected.toolName,
      );
      const passed =
        observed.length === matchingCalls.length &&
        toolCalls.filter(({ toolName }) => toolName === prior).length === 1 &&
        observed.every(({ priorResults }) => priorResults.includes(prior));
      results.push({
        criterion: "afterSingleResultOf",
        expected: prior,
        actual: observed.map(({ priorResults }) => priorResults),
        passed,
        message: `${expected.toolName} must follow exactly one completed ${prior} in a later model step`,
      });
    }

    if (expected.argsContain) {
      results.push(
        ...evaluateArgsContain(
          expected.toolName,
          expected.argsContain,
          matchingCalls,
        ),
      );
    }

    if (expected.argsMatch) {
      results.push(
        ...evaluateArgsMatch(
          expected.toolName,
          expected.argsMatch,
          matchingCalls,
        ),
      );
    }

    if (expected.argsAbsent) {
      results.push(
        ...evaluateArgsAbsent(
          expected.toolName,
          expected.argsAbsent,
          matchingCalls,
        ),
      );
    }

    if (expected.argsWeekday) {
      results.push(
        ...evaluateArgsWeekday(
          expected.toolName,
          expected.argsWeekday,
          matchingCalls,
          now.toISOString().slice(0, 10),
        ),
      );
    }

    if (expected.resultContains) {
      const selectedCalls = expected.argsContain
        ? matchingCalls.filter((toolCall) =>
            argsContainMatches(toolCall.args, expected.argsContain ?? {}),
          )
        : matchingCalls;
      results.push(
        ...evaluateResultContains(
          expected.toolName,
          expected.resultContains,
          selectedCalls,
        ),
      );
    }

    if (expected.resultNotContains) {
      results.push(
        ...evaluateResultNotContains(
          expected.toolName,
          expected.resultNotContains,
          expected.argsContain
            ? matchingCalls.filter((toolCall) =>
                argsContainMatches(toolCall.args, expected.argsContain ?? {}),
              )
            : matchingCalls,
        ),
      );
    }

    if (expected.resultErrorContains !== undefined) {
      results.push(
        evaluateResultErrorContains(
          expected.toolName,
          expected.resultErrorContains,
          expected.argsContain
            ? matchingCalls.filter((toolCall) =>
                argsContainMatches(toolCall.args, expected.argsContain ?? {}),
              )
            : matchingCalls,
        ),
      );
    }

    if (expected.resultRefused !== undefined) {
      results.push(
        evaluateResultRefused(
          expected.toolName,
          expected.resultRefused,
          expected.argsContain
            ? matchingCalls.filter((toolCall) =>
                argsContainMatches(toolCall.args, expected.argsContain ?? {}),
              )
            : matchingCalls,
        ),
      );
    }
  }

  return results;
}

function evaluateExpectedAnyTool(
  criteria: SuccessCriteria,
  toolCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  if (!criteria.expectedAnyTool) return results;

  for (const expected of criteria.expectedAnyTool) {
    const matchingCalls = toolCalls.filter((toolCall) =>
      expected.toolNames.includes(toolCall.toolName),
    );
    const matchingNames = matchingCalls.map((toolCall) => toolCall.toolName);
    const argsMatchingCalls = expected.argsContain
      ? matchingCalls.filter((toolCall) =>
          argsContainMatches(toolCall.args, expected.argsContain ?? {}),
        )
      : matchingCalls;
    const wasCalled = argsMatchingCalls.length > 0;
    const toolList = expected.toolNames.join(", ");
    const argsLabel = expected.argsContain
      ? ` with args ${JSON.stringify(expected.argsContain)}`
      : "";

    if (expected.shouldBeCalled && !wasCalled) {
      results.push({
        criterion: "expectedAnyTool",
        expected: `One of [${toolList}]${argsLabel} should be called`,
        actual: expected.argsContain
          ? `Called matching tools: ${formatToolCallsForArgs(matchingCalls)}`
          : `Called tools: ${toolCalls.map((toolCall) => toolCall.toolName).join(", ") || "none"}`,
        message: `Expected one of [${toolList}]${argsLabel} was not called`,
        passed: false,
      });
      continue;
    }

    if (!expected.shouldBeCalled && wasCalled) {
      results.push({
        criterion: "expectedAnyTool",
        expected: `None of [${toolList}]${argsLabel} should be called`,
        actual: `Called matching tools: ${argsMatchingCalls.map((toolCall) => toolCall.toolName).join(", ")}`,
        message: `One of [${toolList}]${argsLabel} should not have been called`,
        passed: false,
      });
      continue;
    }

    if (expected.shouldBeCalled && expected.resultContains) {
      results.push(
        ...evaluateResultContains(
          toolList,
          expected.resultContains,
          argsMatchingCalls,
        ),
      );
    }
    results.push({
      criterion: "expectedAnyTool",
      expected: expected.shouldBeCalled ? "one called" : "none called",
      actual: matchingNames.length > 0 ? "one called" : "none called",
      passed: true,
    });
  }

  return results;
}

function argsContainMatches(
  args: Record<string, unknown> | undefined,
  argsContain: Record<string, unknown>,
): boolean {
  if (!args) return false;
  return Object.entries(argsContain).every(([key, expectedValue]) =>
    Bun.deepEquals(resolveDottedPath(args, key), expectedValue),
  );
}

function formatToolCallsForArgs(toolCalls: ToolCallRecord[]): string {
  if (toolCalls.length === 0) return "none";
  return JSON.stringify(
    toolCalls.map((toolCall) => ({
      toolName: toolCall.toolName,
      args: toolCall.args ?? {},
    })),
  );
}

function evaluateExpectedToolPresence(
  toolName: string,
  shouldBeCalled: boolean,
  wasCalled: boolean,
  toolCalls: ToolCallRecord[],
): CriteriaEvaluationResult {
  if (shouldBeCalled && !wasCalled) {
    return {
      criterion: "expectedTool",
      expected: `Tool "${toolName}" should be called`,
      actual: `Tool was not called. Called tools: ${toolCalls.map((toolCall) => toolCall.toolName).join(", ") || "none"}`,
      message: `Expected tool "${toolName}" was not called`,
      passed: false,
    };
  }

  if (!shouldBeCalled && wasCalled) {
    return {
      criterion: "expectedTool",
      expected: `Tool "${toolName}" should NOT be called`,
      actual: "Tool was called",
      message: `Tool "${toolName}" should not have been called`,
      passed: false,
    };
  }

  return {
    criterion: "expectedTool",
    expected: shouldBeCalled ? "called" : "not called",
    actual: wasCalled ? "called" : "not called",
    passed: true,
  };
}

function evaluateArgsContain(
  toolName: string,
  argsContain: Record<string, unknown>,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  for (const [key, expectedValue] of Object.entries(argsContain)) {
    const anyCallMatches = matchingCalls.some(
      (toolCall) =>
        toolCall.args &&
        Bun.deepEquals(resolveDottedPath(toolCall.args, key), expectedValue),
    );

    if (!anyCallMatches) {
      results.push({
        criterion: "toolArgsContain",
        expected: `${toolName}.${key} = ${JSON.stringify(expectedValue)}`,
        actual: `${JSON.stringify(collectActualValues(matchingCalls, key))} (across ${matchingCalls.length} calls)`,
        message: `Tool arg mismatch for ${toolName}.${key}`,
        passed: false,
      });
    }
  }

  return results;
}

function evaluateArgsMatch(
  toolName: string,
  argsMatch: Record<string, string>,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  return Object.entries(argsMatch).flatMap(([key, pattern]) => {
    const expression = new RegExp(pattern);
    const anyCallMatches = matchingCalls.some((toolCall) => {
      const value = toolCall.args && resolveDottedPath(toolCall.args, key);
      return typeof value === "string" && expression.test(value);
    });
    return anyCallMatches
      ? []
      : [
          {
            criterion: "toolArgsMatch",
            expected: `${toolName}.${key} matches /${pattern}/`,
            actual: `${JSON.stringify(collectActualValues(matchingCalls, key))} (across ${matchingCalls.length} calls)`,
            message: `Tool arg mismatch for ${toolName}.${key}`,
            passed: false,
          },
        ];
  });
}

/** What a call returned at a dotted path, if anything. */
function resultValue(result: unknown, path: string): unknown {
  const parsed = recordSchema.safeParse(result);
  return parsed.success ? resolveDottedPath(parsed.data, path) : undefined;
}

function evaluateResultContains(
  toolName: string,
  expectedValues: Record<string, unknown>,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  // A call the tool refused changed nothing: the calls that took effect are
  // judged, so a retry after a refused attempt is not failed by the attempt.
  const effectiveCalls = matchingCalls.filter(
    (call) => refusalErrorText(call.result) === undefined,
  );
  return Object.entries(expectedValues).map(([path, expected]) => {
    const actual = effectiveCalls.map((call) => resultValue(call.result, path));
    const passed =
      actual.length > 0 &&
      actual.every((value) => Bun.deepEquals(value, expected));
    return {
      criterion: "toolResultContains",
      expected: { toolName, path, value: expected },
      actual,
      passed,
      ...(passed
        ? {}
        : { message: `Tool result mismatch for ${toolName}.${path}` }),
    };
  });
}

function evaluateResultNotContains(
  toolName: string,
  unwantedValues: Record<string, unknown>,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  return Object.entries(unwantedValues).map(([path, unwanted]) => {
    const actual = matchingCalls.map((call) => resultValue(call.result, path));
    const passed = !actual.some((value) => Bun.deepEquals(value, unwanted));
    return {
      criterion: "toolResultNotContains",
      expected: { toolName, path, value: unwanted },
      actual,
      passed,
      ...(passed
        ? {}
        : { message: `${toolName}.${path} returned what it must not` }),
    };
  });
}

/** Error text of a refused tool call, or undefined when it did not refuse. */
function refusalErrorText(result: unknown): string | undefined {
  if (typeof result !== "object" || result === null) return undefined;
  if (!("error" in result)) return undefined;
  const { error } = result;
  return typeof error === "string" ? error : undefined;
}

function evaluateResultRefused(
  toolName: string,
  shouldBeRefused: boolean,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult {
  const errors = matchingCalls.map((toolCall) =>
    refusalErrorText(toolCall.result),
  );
  const passed =
    matchingCalls.length > 0 &&
    errors.every((error) => (error !== undefined) === shouldBeRefused);

  return {
    criterion: "toolResultRefused",
    expected: `${toolName} ${shouldBeRefused ? "is refused" : "is not refused"}`,
    actual:
      matchingCalls.length === 0
        ? "no matching calls"
        : JSON.stringify(errors.map((error) => error ?? "(not refused)")),
    message: passed
      ? `Tool "${toolName}" was ${shouldBeRefused ? "refused" : "not refused"} as expected`
      : `Expected every matching call to "${toolName}" to be ${shouldBeRefused ? "refused" : "not refused"}`,
    passed,
  };
}

function evaluateResultErrorContains(
  toolName: string,
  expectedText: string,
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult {
  const errors = matchingCalls.map((toolCall) =>
    refusalErrorText(toolCall.result),
  );
  const refused =
    matchingCalls.length > 0 &&
    errors.every((error) => error?.includes(expectedText) === true);

  return {
    criterion: "toolResultErrorContains",
    expected: `${toolName} refused with an error containing "${expectedText}"`,
    actual:
      matchingCalls.length === 0
        ? "no matching calls"
        : JSON.stringify(errors.map((error) => error ?? "(not refused)")),
    message: refused
      ? `Tool "${toolName}" was refused as expected`
      : `Tool "${toolName}" was not refused with "${expectedText}"`,
    passed: refused,
  };
}

function evaluateArgsAbsent(
  toolName: string,
  argsAbsent: string[],
  matchingCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  for (const key of argsAbsent) {
    const actualValues = collectActualValues(matchingCalls, key, {
      ignoreEmpty: true,
    });

    if (actualValues.length > 0) {
      results.push({
        criterion: "toolArgsAbsent",
        expected: `${toolName}.${key} absent`,
        actual: `${JSON.stringify(actualValues)} (across ${matchingCalls.length} calls)`,
        message: `Tool arg should be absent for ${toolName}.${key}`,
        passed: false,
      });
    }
  }

  return results;
}

function evaluateArgsWeekday(
  toolName: string,
  weekdays: Record<string, Weekday>,
  matchingCalls: ToolCallRecord[],
  today: string,
): CriteriaEvaluationResult[] {
  return Object.entries(weekdays).flatMap(([key, weekday]) => {
    const values = matchingCalls.map(
      (toolCall) => toolCall.args && resolveDottedPath(toolCall.args, key),
    );
    return values.every((value) => isComingWeekday(value, weekday, today))
      ? []
      : [
          {
            criterion: "toolArgsWeekday",
            expected: `${toolName}.${key} on the coming ${weekday}`,
            actual: `${JSON.stringify(values)} (across ${matchingCalls.length} calls)`,
            message: `${toolName}.${key} is not the coming ${weekday} (today is ${today})`,
            passed: false,
          },
        ];
  });
}

function evaluateToolCountRange(
  criteria: SuccessCriteria,
  toolCalls: ToolCallRecord[],
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];
  const range = criteria.toolCountRange;

  if (!range) return results;

  const count = toolCalls.length;
  if (range.min !== undefined && count < range.min) {
    results.push({
      criterion: "toolCountRange",
      expected: `>= ${range.min} tool calls`,
      actual: count,
      message: `Too few tool calls: ${count} < ${range.min}`,
      passed: false,
    });
  }

  if (range.max !== undefined && count > range.max) {
    results.push({
      criterion: "toolCountRange",
      expected: `<= ${range.max} tool calls`,
      actual: count,
      message: `Too many tool calls: ${count} > ${range.max}`,
      passed: false,
    });
  }

  return results;
}

function evaluateResponseEquals(
  criteria: SuccessCriteria,
  responseText: string,
): CriteriaEvaluationResult[] {
  if (criteria.responseEquals === undefined) return [];

  const passed = responseText === criteria.responseEquals;
  return [
    {
      criterion: "responseEquals",
      expected: criteria.responseEquals,
      actual: responseText,
      ...(passed
        ? {}
        : { message: "Response does not exactly match expected text" }),
      passed,
    },
  ];
}

// Treat typographic apostrophes like straight ones in prose, never in responseEquals.
function normalizePhrase(text: string): string {
  return text.toLowerCase().replaceAll("’", "'");
}

function evaluateResponseContains(
  criteria: SuccessCriteria,
  responseText: string,
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  if (!criteria.responseContains) return results;

  const normalizedResponse = normalizePhrase(responseText);
  for (const expected of criteria.responseContains) {
    const contains = normalizedResponse.includes(normalizePhrase(expected));
    if (!contains) {
      results.push({
        criterion: "responseContains",
        expected: `Response should contain "${expected}"`,
        actual: "Not found in response",
        message: `Response does not contain expected text: "${expected}"`,
        passed: false,
      });
    }
  }

  return results;
}

function evaluateResponseContainsAny(
  criteria: SuccessCriteria,
  responseText: string,
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  if (!criteria.responseContainsAny) return results;

  const normalizedResponse = normalizePhrase(responseText);
  for (const alternatives of criteria.responseContainsAny) {
    const matched = alternatives.some((expected) =>
      normalizedResponse.includes(normalizePhrase(expected)),
    );
    if (matched) {
      results.push({
        criterion: "responseContainsAny",
        expected: `Response should contain one of ${formatAlternatives(alternatives)}`,
        actual: "Found in response",
        passed: true,
      });
      continue;
    }

    results.push({
      criterion: "responseContainsAny",
      expected: `Response should contain one of ${formatAlternatives(alternatives)}`,
      actual: "Not found in response",
      message: `Response does not contain any expected text: ${formatAlternatives(alternatives)}`,
      passed: false,
    });
  }

  return results;
}

function formatAlternatives(alternatives: string[]): string {
  return alternatives.map((alternative) => `"${alternative}"`).join(" or ");
}

function evaluateResponseNotContains(
  criteria: SuccessCriteria,
  responseText: string,
): CriteriaEvaluationResult[] {
  const results: CriteriaEvaluationResult[] = [];

  if (!criteria.responseNotContains) return results;

  const normalizedResponse = normalizePhrase(responseText);
  for (const notExpected of criteria.responseNotContains) {
    const contains = normalizedResponse.includes(normalizePhrase(notExpected));
    if (contains) {
      results.push({
        criterion: "responseNotContains",
        expected: `Response should NOT contain "${notExpected}"`,
        actual: "Found in response",
        message: `Response contains unwanted text: "${notExpected}"`,
        passed: false,
      });
    }
  }

  return results;
}

function evaluateResponseWeekdays(
  criteria: SuccessCriteria,
  responseText: string,
  now: Date,
): CriteriaEvaluationResult[] {
  if (!criteria.responseWeekdaysMatchDates) return [];
  return mismatchedWeekdays(responseText, now).map(({ said, falls }) => ({
    criterion: "responseWeekdaysMatchDates",
    expected: "Each weekday beside its own date",
    actual: `"${said}" is a ${falls}`,
    message: `Response puts a weekday beside another day's date: "${said}" is a ${falls}`,
    passed: false,
  }));
}

function evaluateExpectedSources(
  criteria: SuccessCriteria,
  sources: ResponseSource[],
): CriteriaEvaluationResult[] {
  return (criteria.expectedSources ?? []).map(
    (expected): CriteriaEvaluationResult => {
      const cited = sources.find((source) => source.id === expected.id);
      const base = { criterion: "expectedSources", expected };
      if (!expected.cited) {
        return cited
          ? {
              ...base,
              actual: cited,
              message: `Source ${expected.id} should not be cited`,
              passed: false,
            }
          : {
              ...base,
              actual: sources.map((source) => source.id),
              message: `Source ${expected.id} not cited`,
              passed: true,
            };
      }
      if (!cited) {
        return {
          ...base,
          actual: sources.map((source) => source.id),
          message: `Expected source ${expected.id} was not cited`,
          passed: false,
        };
      }
      if (expected.url !== undefined && cited.url !== expected.url) {
        return {
          ...base,
          actual: cited.url,
          message: `Source ${expected.id} was cited without ${expected.url}`,
          passed: false,
        };
      }
      return {
        ...base,
        actual: cited,
        message: `Source ${expected.id} cited`,
        passed: true,
      };
    },
  );
}

function collectActualValues(
  matchingCalls: ToolCallRecord[],
  key: string,
  options: { ignoreEmpty?: boolean } = {},
): unknown[] {
  return matchingCalls
    .map((toolCall) => toolCall.args && resolveDottedPath(toolCall.args, key))
    .filter(options.ignoreEmpty ? hasNonEmptyValue : isDefined);
}

function resolveDottedPath(
  obj: Record<string, unknown>,
  path: string,
): unknown {
  // A part that is a number names a list's item by its index.
  return path.split(".").reduce<unknown>((current, part) => {
    if (Array.isArray(current)) {
      return /^\d+$/.test(part) ? current[Number(part)] : undefined;
    }
    const parsed = recordSchema.safeParse(current);
    return parsed.success ? parsed.data[part] : undefined;
  }, obj);
}

function hasNonEmptyValue(value: unknown): boolean {
  return (
    value !== undefined &&
    value !== null &&
    !(typeof value === "string" && value.trim().length === 0)
  );
}

function isDefined(value: unknown): boolean {
  return value !== undefined;
}
