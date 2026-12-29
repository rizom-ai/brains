import { describe, expect, it } from "bun:test";
import { assistantTurnSchema } from "../src/assistant-turn";

describe("assistantTurnSchema", () => {
  const startedAt = "2026-12-15T08:00:00.000Z";

  it("reads a turn recorded before turns recorded their tool calls", () => {
    expect(assistantTurnSchema.parse({ startedAt, retrieved: [] })).toEqual({
      startedAt,
      retrieved: [],
    });
  });

  it("records each tool call by name and outcome, with a refusal's code", () => {
    const toolCalls = [
      { toolName: "unified-inbox_list", ok: true },
      { toolName: "system_get", ok: false, code: "not_found" },
    ];
    expect(
      assistantTurnSchema.parse({ startedAt, retrieved: [], toolCalls })
        .toolCalls,
    ).toEqual(toolCalls);
  });

  it("holds no arguments or results of a call", () => {
    expect(
      assistantTurnSchema.safeParse({
        startedAt,
        retrieved: [],
        toolCalls: [{ toolName: "system_get", ok: true, args: { id: "x" } }],
      }).success,
    ).toBe(false);
  });
});
