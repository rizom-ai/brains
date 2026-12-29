import { describe, it, expect } from "bun:test";
import {
  diagnostics,
  renderModelComparison,
} from "../src/reporters/model-comparison-reporter";
import type { EvaluationSummary, EvaluationResult } from "../src/schemas";

function makeResult(testCaseId: string, passed: boolean): EvaluationResult {
  return {
    testCaseId,
    testCaseName: testCaseId,
    passed,
    timestamp: "2026-03-31T00:00:00Z",
    turnResults: [],
    totalMetrics: {
      promptTokens: 50,
      completionTokens: 50,
      totalTokens: 100,
      toolCallCount: 1,
      durationMs: 500,
      turnCount: 1,
    },
    failures: [],
  };
}

function makeSummary(opts: {
  passedTests: number;
  failedTests: number;
  totalTests: number;
  results?: EvaluationResult[];
}): EvaluationSummary {
  return {
    timestamp: "2026-03-31T00:00:00Z",
    totalTests: opts.totalTests,
    passedTests: opts.passedTests,
    failedTests: opts.failedTests,
    passRate: opts.totalTests > 0 ? opts.passedTests / opts.totalTests : 0,
    avgMetrics: { totalTokens: 450, toolCallCount: 2, durationMs: 1200 },
    results: opts.results ?? [],
  };
}

describe("renderModelComparison", () => {
  it("counts overlapping failures, uses first calls for prompts and never totals a partial price", () => {
    const result = makeResult("both", false);
    result.efficiencyPassed = false;
    result.failures.push({
      criterion: "responseContains",
      expected: "status",
      actual: "missing",
    });
    const calls = [
      { modelId: "a", inputReferenceTokens: 30, estimatedMicroUsd: 7 },
      { modelId: "a", inputReferenceTokens: 80, estimatedMicroUsd: 9 },
    ];
    result.turnResults.push({
      turnIndex: 0,
      userMessage: "Check",
      assistantResponse: "",
      toolCalls: [],
      metrics: { ...result.totalMetrics, modelCalls: calls },
    });
    const summary = makeSummary({
      totalTests: 1,
      failedTests: 1,
      passedTests: 0,
      results: [result],
    });
    expect(diagnostics(summary)).toMatchObject({
      behaviorFailures: 1,
      efficiencyFailures: 1,
      avgFirstInputReferenceTokens: 30,
      observedCalls: 2,
      observedCostMicroUsd: 16,
    });
    result.turnResults[0]?.metrics.modelCalls?.push({
      modelId: "unpriced",
      inputReferenceTokens: 40,
    });
    expect(diagnostics(summary).observedCostMicroUsd).toBeUndefined();
    expect(renderModelComparison([{ model: "a", summary }])).toContain(
      "| a | 1 | 1 | 0 | 2.00 | — | 30 | 3 | — |",
    );
  });

  it("shows per-test pass rates when a model was sampled", () => {
    const md = renderModelComparison([
      {
        model: "gpt-5.6-luna",
        summary: makeSummary({
          passedTests: 4,
          failedTests: 2,
          totalTests: 6,
          results: [
            makeResult("flaky", true),
            makeResult("solid", true),
            makeResult("flaky", false),
            makeResult("solid", true),
            makeResult("flaky", false),
            makeResult("solid", true),
          ],
        }),
      },
    ]);
    expect(md).toContain("| flaky | 1/3 |");
    expect(md).toContain("| solid | 3/3 |");
  });

  it("should produce markdown with summary table", () => {
    const md = renderModelComparison([
      {
        model: "gpt-4o-mini",
        summary: makeSummary({
          passedTests: 9,
          failedTests: 1,
          totalTests: 10,
        }),
      },
      {
        model: "claude-haiku-4-5",
        summary: makeSummary({
          passedTests: 8,
          failedTests: 2,
          totalTests: 10,
        }),
      },
    ]);

    expect(md).toContain("# Model Comparison");
    expect(md).toContain("gpt-4o-mini");
    expect(md).toContain("claude-haiku-4-5");
    expect(md).toContain("90%");
    expect(md).toContain("80%");
  });

  it("should include per-test matrix", () => {
    const md = renderModelComparison([
      {
        model: "gpt-4o-mini",
        summary: makeSummary({
          passedTests: 1,
          failedTests: 1,
          totalTests: 2,
          results: [makeResult("test-a", true), makeResult("test-b", false)],
        }),
      },
      {
        model: "claude-haiku-4-5",
        summary: makeSummary({
          passedTests: 2,
          failedTests: 0,
          totalTests: 2,
          results: [makeResult("test-a", true), makeResult("test-b", true)],
        }),
      },
    ]);

    expect(md).toContain("## Per-Test Results");
    expect(md).toContain("test-a");
    expect(md).toContain("test-b");
    expect(md).toContain("✅");
    expect(md).toContain("❌");
  });

  it("should handle single model", () => {
    const md = renderModelComparison([
      {
        model: "gpt-4o-mini",
        summary: makeSummary({ passedTests: 5, failedTests: 0, totalTests: 5 }),
      },
    ]);

    expect(md).toContain("gpt-4o-mini");
    expect(md).toContain("100%");
  });
});
