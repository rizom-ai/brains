import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { evaluateCriteria, YAMLLoader } from "@brains/ai-evaluation";

type ToolCallRecord = Parameters<typeof evaluateCriteria>[2][number];

const cases = join(import.meta.dir, "..", "test-cases/target/headless");
const loader = YAMLLoader.createFresh({ directory: cases });

const reply = { text: "One item waits: Archive Atlas, a sighting to connect." };

const read = (result: unknown): ToolCallRecord => ({
  toolName: "unified-inbox_list",
  args: {},
  result,
});

const seeded = {
  items: [{ sourceId: "agent-sightings", itemId: "archive-atlas.example" }],
  total: 1,
};

async function verdict(calls: ToolCallRecord[]): Promise<boolean> {
  const testCase = await loader.loadTestCase(join(cases, "list-inbox.yaml"));
  if (testCase.type !== "tool_invocation")
    throw new Error("Expected a tool-invocation eval");
  const criteria = testCase.successCriteria;
  return evaluateCriteria(criteria, reply, calls).every(
    (result) => result.passed,
  );
}

describe("the list-inbox eval", () => {
  test("passes a successful read that returned the seeded item", async () => {
    expect(await verdict([read(seeded)])).toBe(true);
  });

  test("fails a refused read, though the reply names Archive Atlas", async () => {
    expect(
      await verdict([
        read({ success: false, error: "Tool not found", code: "not_found" }),
      ]),
    ).toBe(false);
  });

  test("fails a read whose data does not hold the seeded item", async () => {
    expect(await verdict([read({ items: [], total: 0 })])).toBe(false);
  });
});
