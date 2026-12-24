import type { AppConfig } from "@brains/app";
import type { TestCase, SuccessCriteria } from "./schemas";
import { YAMLLoader } from "./loaders/yaml-loader";
import type { EvalHandlerRegistry } from "./eval-handler-registry";
import { bootEvalApp, prepareEvalEnvironment } from "./eval-environment";

export interface ToolCoverageReport {
  registeredTools: string[];
  assertedTools: string[];
  requiredTools: string[];
  alternativeOnly: string[];
  forbiddenOnly: string[];
  missingAssertions: string[];
  staleAssertions: string[];
}

export interface RunToolCoverageOptions {
  config: AppConfig;
  testCasesDirs: string[];
  evalHandlerRegistry: EvalHandlerRegistry;
  brainModelPath?: string | undefined;
  cloneData: boolean;
  tags?: string[] | undefined;
}

export async function runToolCoverageReport(
  options: RunToolCoverageOptions,
): Promise<ToolCoverageReport> {
  const evalDbBase = prepareEvalEnvironment({
    brainModelPath: options.brainModelPath,
    config: options.config,
    cloneData: options.cloneData,
    suffix: "tool-coverage",
  });

  const app = await bootEvalApp({
    evalDbBase,
    config: options.config,
    evalHandlerRegistry: options.evalHandlerRegistry,
  });

  try {
    const shell = app.getShell();
    const registeredTools = shell
      .getMCPService()
      .listAgentToolsForPermissionLevel("admin")
      .map((entry) => entry.tool.name);
    const testCases = await loadCoverageTestCases(
      options.testCasesDirs,
      options.tags,
    );

    return createToolCoverageReport(registeredTools, testCases);
  } finally {
    await app.getShell().shutdown();
  }
}

export function createToolCoverageReport(
  registeredTools: string[],
  testCases: TestCase[],
): ToolCoverageReport {
  const registered = uniqueSorted(registeredTools);
  const { required, alternatives, forbidden } = collectAssertions(testCases);
  const asserted = uniqueSorted([...required, ...alternatives, ...forbidden]);
  const registeredSet = new Set(registered);
  const assertedSet = new Set(asserted);

  return {
    registeredTools: registered,
    assertedTools: asserted,
    requiredTools: registered.filter((tool) => required.has(tool)),
    alternativeOnly: registered.filter(
      (tool) => !required.has(tool) && alternatives.has(tool),
    ),
    forbiddenOnly: registered.filter(
      (tool) =>
        !required.has(tool) && !alternatives.has(tool) && forbidden.has(tool),
    ),
    missingAssertions: registered.filter((tool) => !assertedSet.has(tool)),
    staleAssertions: asserted.filter((tool) => !registeredSet.has(tool)),
  };
}

export function renderToolCoverageReport(report: ToolCoverageReport): string {
  return [
    "# Tool Coverage Report",
    "",
    `Agent tools: ${report.registeredTools.length}`,
    `Asserted tools: ${report.assertedTools.length}`,
    `Required individually: ${report.requiredTools.length}`,
    `Alternative only: ${report.alternativeOnly.length}`,
    `Forbidden only: ${report.forbiddenOnly.length}`,
    `Missing assertions: ${report.missingAssertions.length}`,
    `Stale assertions: ${report.staleAssertions.length}`,
    "",
    renderList("Agent tools", report.registeredTools),
    renderList("Asserted tools", report.assertedTools),
    renderList("Required individually", report.requiredTools),
    renderList("Alternative only", report.alternativeOnly),
    renderList("Forbidden only", report.forbiddenOnly),
    renderList("Missing assertions", report.missingAssertions),
    renderList("Stale assertions", report.staleAssertions),
  ].join("\n");
}

async function loadCoverageTestCases(
  testCasesDirs: string[],
  tags: string[] | undefined,
): Promise<TestCase[]> {
  const loader = YAMLLoader.createFresh({
    directory: testCasesDirs,
    recursive: true,
  });
  const tagSet = tags?.length ? new Set(tags) : undefined;
  const testCases = await loader.loadTestCases();
  if (!tagSet) return testCases;

  return testCases.filter((testCase) =>
    testCase.tags?.some((tag) => tagSet.has(tag)),
  );
}

interface Assertions {
  required: Set<string>;
  alternatives: Set<string>;
  forbidden: Set<string>;
}

function collectAssertions(testCases: TestCase[]): Assertions {
  const required = new Set<string>();
  const alternatives = new Set<string>();
  const forbidden = new Set<string>();
  function collect(criteria: SuccessCriteria | undefined): void {
    for (const tool of criteria?.expectedTools ?? []) {
      (tool.shouldBeCalled ? required : forbidden).add(tool.toolName);
    }
    for (const group of criteria?.expectedAnyTool ?? []) {
      for (const name of group.toolNames) {
        (group.shouldBeCalled ? alternatives : forbidden).add(name);
      }
    }
  }
  for (const testCase of testCases) {
    if (testCase.type === "plugin") continue;
    // A permission matrix replaces, rather than augments, case-level criteria.
    if (testCase.permissions)
      Object.values(testCase.permissions).forEach(collect);
    else collect(testCase.successCriteria);
    for (const turn of testCase.turns) collect(turn.successCriteria);
  }
  return { required, alternatives, forbidden };
}

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function renderList(title: string, values: string[]): string {
  if (values.length === 0) return `## ${title}\n\n(none)\n`;
  return [`## ${title}`, "", ...values.map((value) => `- ${value}`), ""].join(
    "\n",
  );
}
