import { describe, expect, it } from "bun:test";
import { evaluateCriteria } from "../src/criteria-evaluator";
import { successCriteriaSchema } from "../src/schemas/test-case";
import type { ToolCallRecord } from "../src/schemas";

const content = "# Note\nHard break\\\nLiteral pair\\\\\n";
const criteria = successCriteriaSchema.parse({
  expectedTools: [
    {
      toolName: "system_get",
      argsContain: { entityType: "note", id: "target" },
      resultContains: {
        "entity.content": content,
        "entity.metadata.title": "Note",
      },
    },
  ],
});

function evaluate(calls: ToolCallRecord[]): boolean {
  return evaluateCriteria(criteria, { text: "Saved correctly." }, calls).every(
    (result) => result.passed,
  );
}

function readResult(body: string, title = "Note"): ToolCallRecord {
  return {
    toolName: "system_get",
    args: { entityType: "note", id: "target" },
    result: { entity: { content: body, metadata: { title } } },
  };
}

describe("exact tool result criteria", () => {
  it("requires the requested data whichever tool supplied it", () => {
    const either = successCriteriaSchema.parse({
      expectedAnyTool: [
        {
          toolNames: ["counts", "system_analytics"],
          resultContains: { pending: 1 },
        },
      ],
    });
    const passes = (
      toolName: string,
      result: ToolCallRecord["result"],
    ): boolean =>
      evaluateCriteria(either, { text: "1" }, [{ toolName, result }]).every(
        (entry) => entry.passed,
      );
    expect(passes("counts", { pending: 1 })).toBe(true);
    expect(passes("system_analytics", { pending: 1 })).toBe(true);
    expect(passes("system_analytics", { total: 1 })).toBe(false);
    expect(passes("counts", { error: "Denied" })).toBe(false);
  });
  it("retains resultContains when loading the criteria schema", () => {
    expect(criteria.expectedTools?.[0]?.resultContains).toEqual({
      "entity.content": content,
      "entity.metadata.title": "Note",
    });
  });

  it("passes an exact persisted content and title match", () => {
    expect(evaluate([readResult(content)])).toBe(true);
  });

  it.each([
    content.replaceAll("\\", "\\\\"),
    content.trimEnd(),
    content.replace("Hard break", "Unrequested rewrite"),
  ])("fails changed bytes despite a success claim: %j", (changed) => {
    expect(evaluate([readResult(changed)])).toBe(false);
  });

  it("does not combine body and title from different results", () => {
    expect(
      evaluate([
        readResult(content, "Old title"),
        readResult("Old body", "Note"),
      ]),
    ).toBe(false);
  });

  it("does not ignore an incorrect result when another read matches", () => {
    expect(evaluate([readResult(content), readResult("Old body")])).toBe(false);
  });

  it("scopes results to the entity selected by argsContain", () => {
    const other = {
      ...readResult("Other content"),
      args: { entityType: "note", id: "other" },
    };
    expect(evaluate([other, readResult(content)])).toBe(true);
    expect(evaluate([other, readResult("Old body")])).toBe(false);
    expect(evaluate([other])).toBe(false);
  });

  it.each([undefined, null, { success: false, error: "Not found" }])(
    "fails missing or refused results: %j",
    (result) => {
      expect(evaluate([{ ...readResult(content), result }])).toBe(false);
    },
  );
});

// A model's edit quoted text the note lacks; the tool refused it and the
// retry asked for confirmation, yet the refused call failed the turn.
describe("resultContains over calls the tool refused", () => {
  const proposal = successCriteriaSchema.parse({
    expectedTools: [
      {
        toolName: "system_update",
        resultContains: { needsConfirmation: true },
      },
    ],
  });
  const refused: ToolCallRecord = {
    toolName: "system_update",
    args: { id: "target" },
    result: { success: false, error: "Edit 1: oldText was not found." },
  };
  const proposed = (result: unknown): ToolCallRecord => ({
    toolName: "system_update",
    args: { id: "target" },
    result,
  });
  const passes = (calls: ToolCallRecord[]): boolean =>
    evaluateCriteria(proposal, { text: "Confirmation required." }, calls).every(
      (result) => result.passed,
    );

  it("judges the calls that took effect", () => {
    expect(passes([refused, proposed({ needsConfirmation: true })])).toBe(true);
  });

  it("still needs one call that took effect", () => {
    expect(passes([refused])).toBe(false);
  });

  it("still fails a call that took effect without the result", () => {
    expect(passes([refused, proposed({ updated: "target" })])).toBe(false);
  });
});
