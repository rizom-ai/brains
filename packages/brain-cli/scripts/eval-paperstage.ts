/** A fresh, local-only run of the Paperstage cases with nonzero counts. */
import {
  bootEvalApp,
  EvalHandlerRegistry,
  loadEvalConfig,
  prepareEvalEnvironment,
  TestRunner,
  waitForIndexReadiness,
  waitForJobsToDrain,
  YAMLLoader,
} from "@brains/ai-evaluation";
import {
  PaidWaitlist,
  PaperstageUse,
  WAITLIST_PATH,
} from "@brains/paperstage-intake";
import type { IRuntimeStateNamespace } from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";

/** Seed through the real ledgers, without reaching a newsletter provider. */
export async function seedPaperstageCounts(
  state: IRuntimeStateNamespace,
): Promise<void> {
  const now = Date.now();
  for (const age of [0, 3, 12]) {
    await new PaperstageUse(
      { state, talkAt: async (): Promise<undefined> => undefined },
      () => now - age * 86_400_000,
    ).made(`talk-${age}`);
  }
  for (const i of [1, 2, 3]) {
    const waitlist = new PaidWaitlist({
      state,
      logger: createSilentLogger(),
      changeList: async (): Promise<"unavailable" | "done"> =>
        i === 1 ? "unavailable" : "done",
    });
    await waitlist.join(
      new Request(`https://paperstage.test${WAITLIST_PATH}`, {
        method: "POST",
        headers: {
          origin: "https://paperstage.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: `member${i}@example.com` }),
      }),
      { remoteAddress: `198.51.${i}.7` },
    );
    // Passed on after the answer: the counts are read once it is.
    await waitlist.settled();
  }
}

async function main(): Promise<void> {
  const suite = z
    .enum(["paperstage", "paperstage-reports"])
    .parse(process.argv[2]);
  const selection = await loadEvalConfig({ suite });
  const [model] = selection.models;
  if (!model || !selection.resolveConfig)
    throw new Error("Missing eval model or composition");
  const evalDbBase = prepareEvalEnvironment(selection);
  const app = await bootEvalApp({
    evalDbBase,
    config: selection.resolveConfig(),
    model,
    evalHandlerRegistry: EvalHandlerRegistry.getInstance(),
  });
  try {
    const shell = app.getShell();
    await seedPaperstageCounts(shell.getRuntimeState());
    await waitForJobsToDrain(shell.getJobQueueService());
    await waitForIndexReadiness(shell.getEntityService());
    const runner = new TestRunner(shell.getAgentService());
    const directory = "test-cases/target/paperstage";
    const loader = new YAMLLoader({ directory });
    for (const [name, answer, counts] of [
      ["use", "2", { "measures.0.week": 2, "measures.0.total": 3 }],
      ["waitlist", "1", { waiting: 3, pending: 1, onNewsletter: 2 }],
    ] as const) {
      const test = await loader.loadTestCase(`${directory}/${name}.yaml`);
      if (test.type !== "tool_invocation")
        throw new Error(`Expected ${name} tool case`);
      const expected = test.successCriteria.expectedAnyTool?.[0];
      if (!expected) throw new Error(`Missing ${name} result check`);
      expected.resultContains = { ...expected.resultContains, ...counts };
      delete test.successCriteria.responseContains;
      test.successCriteria.responseEquals = answer;
      const result = await runner.runTest(test, { skipLLMJudge: true });
      console.log(
        JSON.stringify({
          suite,
          model,
          id: test.id,
          passed: result.passed,
          tools: result.turnResults.flatMap((turn) =>
            turn.toolCalls.map((call) => call.toolName),
          ),
          ...result.totalMetrics,
        }),
      );
      if (!result.passed) process.exitCode = 1;
    }
  } finally {
    await app.stop();
  }
}

if (import.meta.main) await main();
