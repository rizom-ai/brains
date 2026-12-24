import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import type { EvaluationSummary } from "../schemas";
import { perTestPassRates, type TestPassRate } from "../sample-aggregation";

/** One run reads pass/fail; sampled runs read as passes out of runs. */
function formatRate(rate: TestPassRate | undefined): string {
  if (!rate) return "—";
  if (rate.runs === 1) return rate.passes === 1 ? "✅" : "❌";
  return `${rate.passes}/${rate.runs}`;
}

export interface ModelResult {
  model: string;
  summary: EvaluationSummary;
}

interface Diagnostics {
  behaviorFailures: number;
  efficiencyFailures: number;
  unjudgedCases: number;
  avgToolCalls: number;
  avgReferenceTokens?: number;
  observedCalls: number;
  avgFirstInputReferenceTokens?: number;
  observedCostMicroUsd?: number;
}

/** Counters can overlap. Observed model calls exclude the judge and background jobs. */
export function diagnostics(summary: EvaluationSummary): Diagnostics {
  const { results, avgMetrics } = summary;
  const turns = results.flatMap((result) => result.turnResults);
  const calls = turns.flatMap((turn) => turn.metrics.modelCalls ?? []);
  const firstInputs = turns.flatMap((turn) => {
    const first = turn.metrics.modelCalls?.[0];
    return first ? [first.inputReferenceTokens] : [];
  });
  const costs = calls.flatMap((call) => call.estimatedMicroUsd ?? []);
  return {
    behaviorFailures: results.filter((result) => result.failures.length > 0)
      .length,
    efficiencyFailures: results.filter(
      (result) => result.efficiencyPassed === false,
    ).length,
    unjudgedCases: results.filter(
      (result) => result.unjudgedRequirements?.length,
    ).length,
    avgToolCalls: avgMetrics.toolCallCount,
    ...(avgMetrics.referenceTokens !== undefined && {
      avgReferenceTokens: Math.round(avgMetrics.referenceTokens),
    }),
    observedCalls: calls.length,
    ...(firstInputs.length > 0 && {
      avgFirstInputReferenceTokens: Math.round(
        firstInputs.reduce((sum, n) => sum + n, 0) / firstInputs.length,
      ),
    }),
    ...(costs.length > 0 &&
      costs.length === calls.length && {
        observedCostMicroUsd: costs.reduce((sum, n) => sum + n, 0),
      }),
  };
}

/**
 * Render a multi-model comparison as markdown.
 */
export function renderModelComparison(results: ModelResult[]): string {
  const lines: string[] = [];

  lines.push("# Model Comparison");
  lines.push("");
  lines.push(
    `_${results.length} models evaluated at ${new Date().toISOString()}_`,
  );
  lines.push("");

  // ── Summary table ──────────────────────────────────────────────────
  lines.push("## Summary");
  lines.push("");
  lines.push(
    "| Model | Pass | Fail | Total | Rate | Avg Tokens | Avg Duration |",
  );
  lines.push(
    "|-------|------|------|-------|------|------------|-------------|",
  );

  for (const { model, summary } of results) {
    const rate =
      summary.totalTests > 0
        ? `${Math.round((summary.passedTests / summary.totalTests) * 100)}%`
        : "N/A";
    const tokens = Math.round(summary.avgMetrics.totalTokens);
    const duration = `${(summary.avgMetrics.durationMs / 1000).toFixed(1)}s`;

    lines.push(
      `| ${model} | ${summary.passedTests} | ${summary.failedTests} | ${summary.totalTests} | ${rate} | ${tokens} | ${duration} |`,
    );
  }

  lines.push("");

  lines.push("## Diagnostic breakdown", "");
  lines.push(
    "Failures may overlap. First input is per observed turn in reference tokens. Estimates cover observed model calls only, not judge or background work.",
    "",
  );
  lines.push(
    "| Model | Behavior failures | Efficiency failures | Unjudged cases | Avg tools | Avg reference tokens | Avg first input | Calls | Estimated USD |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const { model, summary } of results) {
    const d = diagnostics(summary);
    const cost =
      d.observedCostMicroUsd === undefined
        ? "—"
        : (d.observedCostMicroUsd / 1_000_000).toFixed(6);
    lines.push(
      `| ${model} | ${d.behaviorFailures} | ${d.efficiencyFailures} | ${d.unjudgedCases} | ${d.avgToolCalls.toFixed(2)} | ${d.avgReferenceTokens ?? "—"} | ${d.avgFirstInputReferenceTokens ?? "—"} | ${d.observedCalls} | ${cost} |`,
    );
  }
  lines.push("");

  // ── Per-test matrix ────────────────────────────────────────────────
  const allTestIds = new Set<string>();
  for (const { summary } of results) {
    for (const result of summary.results) {
      allTestIds.add(result.testCaseId);
    }
  }

  if (allTestIds.size > 0) {
    const sortedTestIds = [...allTestIds].sort();
    const modelNames = results.map((r) => r.model);

    lines.push("## Per-Test Results");
    lines.push("");
    lines.push(`| Test | ${modelNames.join(" | ")} |`);
    lines.push(`|------|${modelNames.map(() => "------").join("|")}|`);

    const ratesByModel = results.map(({ summary }) =>
      perTestPassRates(summary),
    );
    for (const testId of sortedTestIds) {
      const cells = ratesByModel.map((rates) =>
        formatRate(rates.find((rate) => rate.testCaseId === testId)),
      );
      lines.push(`| ${testId} | ${cells.join(" | ")} |`);
    }

    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Write model comparison report to eval-results/.
 */
export async function writeModelComparisonReport(
  results: ModelResult[],
  outputDirectory: string,
): Promise<void> {
  await mkdir(outputDirectory, { recursive: true });

  // Markdown report
  const md = renderModelComparison(results);
  await writeFile(join(outputDirectory, "model-comparison.md"), md, "utf-8");

  // JSON report
  const json = results.map(({ model, summary }) => ({
    model,
    passed: summary.passedTests,
    failed: summary.failedTests,
    total: summary.totalTests,
    passRate: `${Math.round((summary.passedTests / summary.totalTests) * 100)}%`,
    avgTokens: Math.round(summary.avgMetrics.totalTokens),
    avgDurationMs: Math.round(summary.avgMetrics.durationMs),
    diagnostics: diagnostics(summary),
    perTest: Object.fromEntries(
      perTestPassRates(summary).map((rate) => [
        rate.testCaseId,
        rate.runs === 1
          ? rate.passes === 1
            ? "pass"
            : "fail"
          : `${rate.passes}/${rate.runs}`,
      ]),
    ),
  }));
  await writeFile(
    join(outputDirectory, "model-comparison.json"),
    JSON.stringify(json, null, 2),
    "utf-8",
  );
}
