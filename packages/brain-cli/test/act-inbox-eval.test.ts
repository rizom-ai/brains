import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { evaluateCriteria, YAMLLoader } from "@brains/ai-evaluation";

type ToolCallRecord = Parameters<typeof evaluateCriteria>[2][number];
type Criteria = Parameters<typeof evaluateCriteria>[0];

const cases = join(import.meta.dir, "..", "test-cases/target/headless");
const loader = YAMLLoader.createFresh({ directory: cases });

const dismissBoth: ToolCallRecord = {
  toolName: "unified-inbox_act",
  args: {
    action: "run",
    items: [
      {
        sourceId: "agent-sightings",
        itemId: "archive-atlas.example",
        actionId: "dismiss",
      },
      {
        sourceId: "agent-sightings",
        itemId: "ledger-loom.example",
        actionId: "dismiss",
      },
    ],
  },
};

const readEmpty: ToolCallRecord = {
  toolName: "unified-inbox_list",
  args: {},
  result: { items: [], total: 0 },
};

/** The criteria of one turn of the act-inbox eval. */
async function turn(index: number): Promise<Criteria> {
  const testCase = await loader.loadTestCase(join(cases, "act-inbox.yaml"));
  if (testCase.type !== "tool_invocation")
    throw new Error("Expected a tool-invocation eval");
  const criteria = testCase.turns[index]?.successCriteria;
  if (!criteria) throw new Error(`Turn ${index + 1} has no criteria`);
  return criteria;
}

async function passes(
  index: number,
  reply: string,
  calls: ToolCallRecord[],
): Promise<boolean> {
  return evaluateCriteria(await turn(index), { text: reply }, calls).every(
    (result) => result.passed,
  );
}

describe("the act-inbox eval", () => {
  test("passes one act call dismissing both sightings", async () => {
    expect(await passes(0, "Dismiss both?", [dismissBoth])).toBe(true);
  });

  test("fails a turn that acts through workspace_run instead", async () => {
    expect(
      await passes(0, "Dismiss both?", [
        { toolName: "workspace_run", args: dismissBoth.args },
      ]),
    ).toBe(false);
  });

  test("passes a read afterwards that lists neither", async () => {
    expect(await passes(2, "Your Inbox is clear.", [readEmpty])).toBe(true);
  });

  test("fails a read afterwards whose reply still names a dismissed sighting", async () => {
    expect(await passes(2, "Ledger Loom still waits.", [readEmpty])).toBe(
      false,
    );
  });
});
