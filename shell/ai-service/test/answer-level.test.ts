import { describe, expect, it } from "bun:test";
import type { Message } from "@brains/conversation-service";
import { answerLevelOf } from "../src/answer-level";

type Made = Parameters<typeof answerLevelOf>[0];

const nothing: Made = {
  steps: [],
  contextItems: undefined,
  history: [],
  attachments: [],
};

function called(toolName: string, output: unknown): Made["steps"] {
  return [
    {
      toolCalls: [{ toolCallId: "1", toolName, input: {} }],
      toolResults: [{ toolCallId: "1", toolName, output }],
    },
  ];
}
const found = (...visibilities: string[]): unknown => ({
  success: true,
  data: {
    results: visibilities.map((visibility, index) => ({
      entity: { id: `n${index}`, entityType: "note", visibility },
      score: 1,
    })),
  },
});

function earlier(answerLevel: string): Message[] {
  const base = { conversationId: "c", timestamp: "2026-12-01T00:00:00.000Z" };
  return [
    {
      ...base,
      id: "q",
      role: "user",
      content: "?",
      metadata: JSON.stringify({ userPermissionLevel: "admin" }),
    },
    {
      ...base,
      id: "a",
      role: "assistant",
      content: "!",
      metadata: JSON.stringify({ userPermissionLevel: "admin", answerLevel }),
    },
  ];
}

describe("answerLevelOf", () => {
  it("is the team's when nothing was looked up", () => {
    expect(answerLevelOf(nothing)).toBe("trusted");
  });

  it("is the team's when every record read is", () => {
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_search", found("public", "shared")),
      }),
    ).toBe("trusted");
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_get", {
          success: true,
          data: { entity: { id: "n", visibility: "shared" } },
        }),
      }),
    ).toBe("trusted");
  });

  it("stays with admins when one record is restricted, or shared some other way", () => {
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_search", found("shared", "restricted")),
      }),
    ).toBe("admin");
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_get", {
          success: true,
          data: { entity: { id: "n", sharedWith: "the group" } },
        }),
      }),
    ).toBe("admin");
  });

  it("stays with admins when a result says more than its records", () => {
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_search", {
          success: true,
          data: { results: [], belowThreshold: "Weaker matches: Budget" },
        }),
      }),
    ).toBe("admin");
  });

  it("stays with admins for any other tool, and for a call without a result", () => {
    expect(
      answerLevelOf({
        ...nothing,
        steps: called("system_status", { success: true, data: {} }),
      }),
    ).toBe("admin");
    expect(
      answerLevelOf({
        ...nothing,
        steps: [
          {
            toolCalls: [{ toolCallId: "1", toolName: "system_get", input: {} }],
            toolResults: [],
          },
        ],
      }),
    ).toBe("admin");
  });

  it("stays with admins when an earlier answer it could repeat does", () => {
    expect(answerLevelOf({ ...nothing, history: earlier("trusted") })).toBe(
      "trusted",
    );
    expect(answerLevelOf({ ...nothing, history: earlier("admin") })).toBe(
      "admin",
    );
  });

  it("stays with admins when the brain attached or remembered what only they read", () => {
    const text = {
      kind: "text" as const,
      filename: "a.md",
      mediaType: "text/markdown",
      content: "x",
    };
    expect(answerLevelOf({ ...nothing, attachments: [text] })).toBe("trusted");
    expect(
      answerLevelOf({
        ...nothing,
        attachments: [{ ...text, adminsOnly: true }],
      }),
    ).toBe("admin");
    expect(
      answerLevelOf({
        ...nothing,
        contextItems: [{ id: "m", source: "memory", content: "x" }],
      }),
    ).toBe("admin");
  });
});
