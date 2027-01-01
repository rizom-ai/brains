import { describe, expect, it } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";

import {
  buildAgentContactCandidateContext,
  buildAgentContactCandidates,
  buildEntityMemoryContext,
  buildEntityMemoryRefs,
  buildRetrievedEntityRefs,
} from "../src/entity-memory-refs";
import { buildSourcesCardFromContextItems } from "../src/answer-sources";
import {
  buildTurnToolCalls,
  confirmationFrom,
  extractToolResults,
  stepFailures,
  toolCallArgs,
  toolResultFrom,
} from "../src/agent-results";

describe("buildRetrievedEntityRefs", () => {
  const entity = (id: string): Record<string, unknown> => ({
    id,
    entityType: "note",
    content: "Body",
  });

  it("records entities that successful reads returned, once each", () => {
    expect(
      buildRetrievedEntityRefs([
        { toolName: "system_get", data: { entity: entity("seed") } },
        {
          toolName: "system_search",
          data: {
            results: [{ entity: entity("seed") }, { entity: entity("b") }],
          },
        },
      ]),
    ).toEqual([
      { entityType: "note", entityId: "seed" },
      { entityType: "note", entityId: "b" },
    ]);
  });

  it("pins exact reads, not Board summaries, search hits or requested ids", () => {
    const grant = {
      id: "grant",
      entityType: "opportunity",
      contentHash: "version",
    };
    expect(
      buildRetrievedEntityRefs([
        { toolName: "action-board_list", data: { cards: [{ id: "other" }] } },
        {
          toolName: "action-board_list",
          args: { card: "wrong" },
          data: {
            open: { id: "room", revision: "card-rev", notes: "private" },
          },
        },
        { toolName: "system_get", data: { entity: grant } },
        {
          toolName: "system_search",
          data: {
            results: [{ entity: grant }, { entity: { ...grant, id: "other" } }],
          },
        },
      ]),
    ).toEqual([
      { entityType: "action-item", entityId: "room", revision: "card-rev" },
      { entityType: "opportunity", entityId: "grant", revision: "version" },
      { entityType: "opportunity", entityId: "other" },
    ]);
  });

  it("pins a record opened from the agenda, not the rows beside it", () => {
    expect(
      buildRetrievedEntityRefs([
        {
          toolName: "opportunity-agenda_list",
          data: {
            decide: { rows: [{ id: "other" }] },
            open: { id: "grant", revision: "version", text: "private" },
          },
        },
      ]),
    ).toEqual([
      { entityType: "opportunity", entityId: "grant", revision: "version" },
    ]);
  });

  it("ignores failed reads and non-read tools", () => {
    expect(
      buildRetrievedEntityRefs([
        {
          toolName: "system_get",
          error: { code: "not_found", message: "Missing" },
        },
        { toolName: "system_create", data: { entityId: "new" } },
        { toolName: "system_list", data: { entities: [entity("x")] } },
      ]),
    ).toEqual([]);
  });
});

describe("buildTurnToolCalls", () => {
  it("distinguishes successful starts from named active lookups without copying private data", () => {
    const start = {
      toolName: "playbook_manage",
      args: { action: "start" },
      data: {
        activeRun: { id: "run-1", status: "active", context: "private" },
      },
    };
    expect(
      buildTurnToolCalls([
        start,
        { ...start, args: { action: "status", playbookId: "board-review" } },
        { ...start, args: { action: "status", runId: "run-1" } },
        { ...start, args: { action: "status" } },
        { ...start, data: { activeRun: { id: "run-1", status: "completed" } } },
        { ...start, error: { message: "failed" } },
        { ...start, toolName: "other" },
      ]),
    ).toEqual([
      { toolName: "playbook_manage", ok: true, startedRunId: "run-1" },
      { toolName: "playbook_manage", ok: true, checkedRunId: "run-1" },
      { toolName: "playbook_manage", ok: true, checkedRunId: "run-1" },
      { toolName: "playbook_manage", ok: true },
      { toolName: "playbook_manage", ok: true },
      { toolName: "playbook_manage", ok: false },
      { toolName: "other", ok: true },
    ]);
  });

  it("keeps a completed review as the lookup target, never a new start", () => {
    const toolName = "playbook_manage";
    const completed = { id: "prior", status: "completed" };
    const named = { playbookId: "opportunity-review" };
    const lookup = { toolName, ok: true, checkedRunId: "prior" };
    expect(
      buildTurnToolCalls([
        {
          toolName,
          args: { action: "status", ...named },
          data: { activeRun: completed },
        },
        {
          toolName,
          args: { action: "start", ...named },
          data: { completedReview: completed },
        },
        {
          toolName,
          args: { action: "status" },
          data: { activeRun: completed },
        },
      ]),
    ).toEqual([lookup, lookup, { toolName, ok: true }]);
  });

  it("records each call in order, by name and whether it answered", () => {
    expect(
      buildTurnToolCalls([
        {
          toolName: "unified-inbox_list",
          args: { limit: 20 },
          data: { total: 2 },
        },
        {
          toolName: "system_get",
          args: { id: "x" },
          error: { code: "not_found", message: "No note x" },
        },
        {
          toolName: "system_get",
          error: { message: "SDK rejected the tool call" },
        },
        { toolName: "unified-inbox_list", data: { total: 2 } },
      ]),
    ).toEqual([
      { toolName: "unified-inbox_list", ok: true },
      { toolName: "system_get", ok: false, code: "not_found" },
      { toolName: "system_get", ok: false },
      { toolName: "unified-inbox_list", ok: true },
    ]);
  });
});

describe("extractToolResults", () => {
  it("keeps a rejected SDK attempt visible before a successful repair proposal", () => {
    const input = {
      entityType: "note",
      id: "plan",
      operation: {
        kind: "edits",
        edits: [{ oldText: "old", newText: "new" }],
        fields: { title: "New" },
      },
    };
    const error = new Error("Invalid tool input: mixed operation branches");
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "invalid",
            toolName: "system_update",
            input,
            invalid: true,
            error,
          },
        ],
        content: [
          {
            type: "tool-error",
            toolCallId: "invalid",
            toolName: "system_update",
            input,
            error,
          },
        ],
        toolResults: [],
      },
      {
        toolCalls: [
          {
            toolCallId: "repair",
            toolName: "system_update",
            input: {
              ...input,
              operation: { kind: "edits", edits: input.operation.edits },
            },
          },
        ],
        toolResults: [
          {
            toolCallId: "repair",
            toolName: "system_update",
            output: {
              needsConfirmation: true,
              toolName: "system_update",
              summary: "Update plan?",
              args: {
                ...input,
                operation: { kind: "edits", edits: input.operation.edits },
                confirmed: true,
              },
            },
          },
        ],
      },
    ]);
    expect(results.totalToolCalls).toBe(2);
    expect(results.toolResults).toEqual([
      {
        toolName: "system_update",
        args: input,
        error: { code: "invalid_tool_call", message: error.message },
      },
    ]);
    expect(results.pendingConfirmations).toHaveLength(1);
  });

  it("records SDK execution exceptions that are absent from toolResults", () => {
    const input = { entityType: "note", id: "plan" };
    const results = extractToolResults([
      {
        toolCalls: [{ toolCallId: "failed", toolName: "system_get", input }],
        content: [
          {
            type: "tool-error",
            toolCallId: "failed",
            toolName: "system_get",
            input,
            error: new Error("Storage unavailable"),
          },
        ],
        toolResults: [],
      },
    ]);
    expect(results.totalToolCalls).toBe(1);
    expect(results.toolResults).toEqual([
      {
        toolName: "system_get",
        args: input,
        error: {
          code: "tool_execution_failed",
          message: "Storage unavailable",
        },
      },
    ]);
  });

  it("records malformed JSON calls even without record-shaped arguments", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "malformed",
            toolName: "system_update",
            input: "{broken",
            invalid: true,
            error: new Error("Invalid JSON"),
          },
        ],
        toolResults: [],
      },
    ]);
    expect(results.totalToolCalls).toBe(1);
    expect(results.toolResults).toEqual([
      {
        toolName: "system_update",
        error: { code: "invalid_tool_call", message: "Invalid JSON" },
      },
    ]);
  });

  it("omits cached duplicate read results from extracted metrics records", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "tool-1",
            toolName: "system_get",
            input: { entityType: "deck", id: "deck-1" },
          },
          {
            toolCallId: "tool-2",
            toolName: "system_get",
            input: { entityType: "deck", id: "deck-1" },
          },
        ],
        toolResults: [
          {
            toolCallId: "tool-1",
            toolName: "system_get",
            output: {
              success: true,
              data: {
                entity: { id: "deck-1", entityType: "deck", metadata: {} },
              },
            },
          },
          {
            toolCallId: "tool-2",
            toolName: "system_get",
            output: {
              success: true,
              cached: true,
              data: {
                entity: { id: "deck-1", entityType: "deck", metadata: {} },
              },
            },
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([
      {
        toolName: "system_get",
        args: { entityType: "deck", id: "deck-1" },
        data: { entity: { id: "deck-1", entityType: "deck", metadata: {} } },
      },
    ]);
  });

  it("preserves structured tool error codes for follow-up candidates", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "tool-1",
            toolName: "agent_call",
            input: { agent: "unknown.example", message: "hello" },
          },
        ],
        toolResults: [
          {
            toolCallId: "tool-1",
            toolName: "agent_call",
            output: {
              success: false,
              error:
                "Agent unknown.example is not in your directory. Add it first.",
              code: "agent_not_saved",
            },
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([
      {
        toolName: "agent_call",
        args: { agent: "unknown.example", message: "hello" },
        error: {
          message:
            "Agent unknown.example is not in your directory. Add it first.",
          code: "agent_not_saved",
        },
      },
    ]);
  });

  it("surfaces structured cards returned by successful tool data", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "tool-1",
            toolName: "playbook_manage",
            input: { action: "start", playbookId: "rover-onboarding" },
          },
        ],
        toolResults: [
          {
            toolCallId: "tool-1",
            toolName: "playbook_manage",
            output: {
              success: true,
              data: {
                cards: [
                  {
                    kind: "actions",
                    id: "actions:playbook:run-1",
                    title: "Continue onboarding",
                    actions: [
                      {
                        type: "event",
                        id: "playbook:run-1:NEXT",
                        label: "Keep going",
                        event: "NEXT",
                      },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
    ]);

    expect(results.cards).toEqual([
      {
        kind: "actions",
        id: "actions:playbook:run-1",
        title: "Continue onboarding",
        actions: [
          {
            type: "event",
            id: "playbook:run-1:NEXT",
            label: "Keep going",
            event: "NEXT",
          },
        ],
      },
    ]);
  });

  const confirmationOutput = (
    toolName: string,
    summary: string,
  ): Record<string, unknown> => ({
    needsConfirmation: true,
    toolName,
    summary,
    completionSummary: `${summary} done`,
    preview: `${summary} preview`,
    args: { id: "plan", confirmed: true },
  });

  it("turns a confirmation request into a pending confirmation and its approval card", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "call-1",
            toolName: "system_delete",
            input: { id: "plan" },
          },
        ],
        toolResults: [
          {
            toolCallId: "call-1",
            toolName: "system_delete",
            output: confirmationOutput("system_delete", "Delete plan?"),
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([]);
    const { id } = expectDefined(results.pendingConfirmations[0]);
    expect(id).toStartWith("approval:");
    expect(results.pendingConfirmations).toEqual([
      {
        id,
        toolCallId: "call-1",
        toolName: "system_delete",
        summary: "Delete plan?",
        completionSummary: "Delete plan? done",
        preview: "Delete plan? preview",
        args: { id: "plan", confirmed: true },
      },
    ]);
    expect(results.cards).toEqual([
      {
        kind: "tool-approval",
        id,
        toolCallId: "call-1",
        toolName: "system_delete",
        summary: "Delete plan?",
        completionSummary: "Delete plan? done",
        preview: "Delete plan? preview",
        state: "approval-requested",
        input: { id: "plan" },
      },
    ]);
  });

  it("links an approval to its card even without a provider call ID", () => {
    const results = extractToolResults([
      {
        toolCalls: [{ toolCallId: "read", toolName: "system_get", input: {} }],
        toolResults: [
          {
            toolCallId: "read",
            toolName: "system_get",
            output: { success: true, data: { ok: true } },
          },
        ],
      },
      {
        toolCalls: [
          { toolCallId: "", toolName: "system_delete", input: { id: "a" } },
          { toolCallId: "other", toolName: "system_get", input: {} },
        ],
        toolResults: [
          {
            toolCallId: "",
            toolName: "system_delete",
            output: {
              needsConfirmation: true,
              toolName: "system_delete",
              summary: "Delete a?",
              args: { id: "a" },
            },
          },
        ],
      },
    ]);

    const { id } = expectDefined(results.pendingConfirmations[0]);
    expect(id).toStartWith("approval:");
    expect(results.pendingConfirmations).toEqual([
      {
        id,
        toolCallId: "",
        toolName: "system_delete",
        summary: "Delete a?",
        args: { id: "a" },
      },
    ]);
    expect(results.cards).toEqual([
      {
        kind: "tool-approval",
        id,
        toolCallId: "",
        toolName: "system_delete",
        summary: "Delete a?",
        state: "approval-requested",
      },
    ]);
  });

  it.each(["confirmationToken", "_rizomConfirmationToken"])(
    "keeps distinct actions but ignores key order and a fresh %s on retry",
    (tokenField) => {
      const toolName = "system_create";
      const proposals = [
        { title: "Plan", source: { messageId: "m", startAfter: "A" } },
        { source: { startAfter: "A", messageId: "m" }, title: "Plan" },
        { title: "Plan", source: { messageId: "m", startAfter: "B" } },
      ];
      const toolResults = proposals.map((action, i) => ({
        toolName,
        toolCallId: `call-${i}`,
        output: {
          ...confirmationOutput(toolName, "Create plan?"),
          args: { ...action, confirmed: true, [tokenField]: `token-${i}` },
        },
      }));
      // The tool resolves the source. Neither the call label nor the
      // model's input is enough to identify what approval will save.
      const toolCalls = toolResults.map(({ toolCallId }) => ({
        toolName,
        toolCallId,
        input: { title: "Plan" },
      }));
      const results = extractToolResults([{ toolCalls, toolResults }]);
      expect(results.pendingConfirmations.map(({ args }) => args)).toEqual([
        toolResults[0]?.output.args,
        toolResults[2]?.output.args,
      ]);
      expect(
        results.pendingConfirmations.map((item) => item.toolCallId),
      ).toEqual(["call-0", "call-2"]);
      expect(results.cards.map(({ id }) => id)).toEqual(
        results.pendingConfirmations.map(({ id }) => id),
      );
      expect(results.totalToolCalls).toBe(3);
    },
  );

  it.each(["", "reused"])(
    "keeps the decisions separate when both provider call IDs are '%s'",
    (toolCallId) => {
      const toolName = "system_delete";
      const toolCalls = ["one", "two"].map((id) => ({
        toolCallId,
        toolName,
        input: { id },
      }));
      const toolResults = toolCalls.map(({ input }) => ({
        toolCallId,
        toolName,
        output: {
          ...confirmationOutput(toolName, `Delete ${input.id}?`),
          args: input,
        },
      }));
      const { pendingConfirmations, cards } = extractToolResults([
        { toolCalls, toolResults },
      ]);
      const ids = pendingConfirmations.map(({ id }) => id);
      expect(new Set(ids).size).toBe(2);
      expect(cards.map(({ id }) => id)).toEqual(ids);
      expect(
        new Set(pendingConfirmations.map((item) => item.toolCallId)).size,
      ).toBe(2);
      for (const card of cards) expect(card).not.toHaveProperty("input");
    },
  );

  it("still asks for a decision on every send of the same peer message", () => {
    const toolName = "agent_call";
    const input = { agent: "partner.example", message: "Are you open?" };
    const toolCalls = ["one", "two"].map((toolCallId) => ({
      toolName,
      toolCallId,
      input,
    }));
    const toolResults = toolCalls.map(({ toolCallId }) => ({
      toolName,
      toolCallId,
      output: { ...confirmationOutput(toolName, "Send?"), args: input },
    }));
    const { pendingConfirmations } = extractToolResults([
      { toolCalls, toolResults },
    ]);
    expect(new Set(pendingConfirmations.map(({ id }) => id)).size).toBe(2);
  });

  it("asks once per action in a step and stops at the step that asked", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          { toolCallId: "del-1", toolName: "system_delete", input: {} },
          { toolCallId: "del-2", toolName: "system_delete", input: {} },
          { toolCallId: "upd-1", toolName: "system_update", input: {} },
          { toolCallId: "get-1", toolName: "system_get", input: {} },
        ],
        toolResults: [
          {
            toolCallId: "del-1",
            toolName: "system_delete",
            output: confirmationOutput("system_delete", "Delete plan?"),
          },
          {
            toolCallId: "del-2",
            toolName: "system_delete",
            output: confirmationOutput("system_delete", "Delete the plan?"),
          },
          {
            toolCallId: "upd-1",
            toolName: "system_update",
            output: confirmationOutput("system_update", "Update?"),
          },
          {
            toolCallId: "get-1",
            toolName: "system_get",
            output: { success: true, data: { ok: true } },
          },
        ],
      },
      {
        toolCalls: [{ toolCallId: "late", toolName: "system_get", input: {} }],
        toolResults: [
          {
            toolCallId: "late",
            toolName: "system_get",
            output: { success: true, data: { late: true } },
          },
        ],
      },
    ]);

    expect(
      results.pendingConfirmations.map(
        (confirmation) => confirmation.toolCallId,
      ),
    ).toEqual(["del-1", "upd-1"]);
    expect(results.cards.map((card) => card.id)).toEqual(
      results.pendingConfirmations.map(({ id }) => id),
    );
    expect(results.toolResults).toEqual([
      { toolName: "system_get", args: {}, data: { ok: true } },
    ]);
    expect(results.totalToolCalls).toBe(4);
  });

  it("records a failed call once, however many ways the SDK reports it", () => {
    const error = new Error("boom");
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "bad",
            toolName: "system_get",
            input: { id: "x" },
            error,
          },
          { toolCallId: "thrown", toolName: "system_get", input: "raw" },
        ],
        content: [
          { type: "text" },
          {
            type: "tool-error",
            toolCallId: "bad",
            toolName: "system_get",
            input: { id: "x" },
            error,
          },
          {
            type: "tool-error",
            toolCallId: "thrown",
            toolName: "system_get",
            input: "raw",
            error: "string failure",
          },
          {
            type: "tool-error",
            toolCallId: "thrown",
            toolName: "system_get",
            input: "raw",
            error: "again",
          },
        ],
        toolResults: [
          {
            toolCallId: "bad",
            toolName: "system_get",
            output: { success: true, data: { ok: true } },
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([
      {
        toolName: "system_get",
        args: { id: "x" },
        error: { code: "invalid_tool_call", message: "boom" },
      },
      {
        toolName: "system_get",
        error: {
          code: "tool_execution_failed",
          message: "Tool execution failed",
        },
      },
    ]);
  });

  it("skips null outputs and keeps unrecognized outputs by tool name only", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          { toolCallId: "nil", toolName: "system_get", input: { id: "a" } },
          { toolCallId: "odd", toolName: "system_get", input: { id: "b" } },
        ],
        toolResults: [
          { toolCallId: "nil", toolName: "system_get", output: null },
          {
            toolCallId: "odd",
            toolName: "system_get",
            output: "plain text",
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([{ toolName: "system_get" }]);
  });

  it("keeps a successful result's job and its attachment card in order", () => {
    const results = extractToolResults([
      {
        toolCalls: [
          {
            toolCallId: "img",
            toolName: "image_generate",
            input: { prompt: "a fox" },
          },
          {
            toolCallId: "plain",
            toolName: "system_get",
            input: { id: "x" },
          },
        ],
        toolResults: [
          {
            toolCallId: "img",
            toolName: "image_generate",
            output: {
              success: true,
              data: {
                jobId: "job-1",
                entityId: "fox",
                attachment: {
                  mediaType: "image/png",
                  url: "/a/fox.png",
                },
              },
            },
          },
          {
            toolCallId: "plain",
            toolName: "system_get",
            output: { success: true, data: { ok: true } },
          },
        ],
      },
    ]);

    expect(results.toolResults).toEqual([
      {
        toolName: "image_generate",
        args: { prompt: "a fox" },
        jobId: "job-1",
        data: {
          jobId: "job-1",
          entityId: "fox",
          attachment: { mediaType: "image/png", url: "/a/fox.png" },
        },
      },
      { toolName: "system_get", args: { id: "x" }, data: { ok: true } },
    ]);
    expect(results.cards).toEqual([
      {
        kind: "attachment",
        id: "attachment:fox",
        jobId: "job-1",
        title: "Generated image",
        description:
          "image generation has been queued. This artifact will open once the job completes.",
        attachment: { mediaType: "image/png", url: "/a/fox.png" },
      },
    ]);
  });
});

describe("a step's tool-call arguments", () => {
  it("are the record-shaped inputs of calls that carry an id", () => {
    const args = toolCallArgs({
      toolCalls: [
        { toolCallId: "a", toolName: "system_get", input: { id: "x" } },
        { toolCallId: "", toolName: "system_get", input: { id: "y" } },
        { toolCallId: "b", toolName: "system_get", input: "{broken" },
        { toolCallId: "c", toolName: "system_get", input: {} },
      ],
      toolResults: [],
    });

    expect([...args]).toEqual([
      ["a", { id: "x" }],
      ["c", {}],
    ]);
  });
});

describe("a step's failures", () => {
  it("are rejected calls, then execution errors, each call once", () => {
    const error = new Error("rejected");
    const step = {
      toolCalls: [
        {
          toolCallId: "invalid",
          toolName: "system_update",
          input: { id: "a" },
          invalid: true,
        },
        { toolCallId: "ok", toolName: "system_get", input: { id: "b" } },
        {
          toolCallId: "errored",
          toolName: "system_get",
          input: { id: "c" },
          error,
        },
      ],
      content: [
        {
          type: "tool-error",
          toolCallId: "invalid",
          toolName: "system_update",
          input: { id: "a" },
          error,
        },
        {
          type: "tool-error",
          toolCallId: "thrown",
          toolName: "system_get",
          input: "raw",
          error: new Error("Storage unavailable"),
        },
        {
          type: "tool-error",
          toolCallId: "thrown",
          toolName: "system_get",
          input: "raw",
          error: new Error("again"),
        },
        { type: "tool-error", toolCallId: "partial" },
      ],
      toolResults: [],
    };

    const failures = stepFailures(
      step,
      new Map([
        ["invalid", { id: "a" }],
        ["thrown", { from: "call" }],
      ]),
    );

    expect([...failures.callIds]).toEqual(["invalid", "errored", "thrown"]);
    expect(failures.results).toEqual([
      {
        toolName: "system_update",
        args: { id: "a" },
        error: {
          code: "invalid_tool_call",
          message: "SDK rejected the tool call",
        },
      },
      {
        toolName: "system_get",
        error: { code: "invalid_tool_call", message: "rejected" },
      },
      {
        toolName: "system_get",
        args: { from: "call" },
        error: {
          code: "tool_execution_failed",
          message: "Storage unavailable",
        },
      },
    ]);
  });

  it("are none for a step whose calls all ran", () => {
    const failures = stepFailures(
      {
        toolCalls: [{ toolCallId: "ok", toolName: "system_get", input: {} }],
        toolResults: [],
      },
      new Map(),
    );

    expect(failures.results).toEqual([]);
    expect(failures.callIds.size).toBe(0);
  });
});

describe("a confirmation request", () => {
  it("becomes a pending confirmation and an approval card from the same fields", () => {
    const requested = confirmationFrom({
      toolResult: {
        toolCallId: "call-1",
        toolName: "system_delete",
        output: {
          needsConfirmation: true,
          toolName: "system_delete",
          summary: "Delete plan?",
          completionSummary: "Deleted plan",
          preview: "plan.md",
          args: { id: "plan", confirmed: true },
        },
      },
      args: { id: "plan" },
    });

    const { id } = expectDefined(requested).confirmation;
    expect(id).toStartWith("approval:");
    expect(requested).toEqual({
      confirmation: {
        id,
        toolCallId: "call-1",
        toolName: "system_delete",
        summary: "Delete plan?",
        completionSummary: "Deleted plan",
        preview: "plan.md",
        args: { id: "plan", confirmed: true },
      },
      card: {
        kind: "tool-approval",
        id,
        toolCallId: "call-1",
        toolName: "system_delete",
        summary: "Delete plan?",
        completionSummary: "Deleted plan",
        preview: "plan.md",
        state: "approval-requested",
        input: { id: "plan" },
      },
    });
  });

  it.each(["", "provider-call"])(
    "uses a new approval ID on every turn even when the call ID repeats (%s)",
    (toolCallId) => {
      const proposal = {
        toolResult: {
          toolCallId,
          toolName: "system_delete",
          output: {
            needsConfirmation: true,
            toolName: "system_delete",
            summary: "Delete?",
            args: {},
          },
        },
        args: undefined,
      };
      const requested = expectDefined(confirmationFrom(proposal));
      const { id } = requested.confirmation;
      expect(id).toStartWith("approval:");
      const next = expectDefined(confirmationFrom(proposal));
      expect(next.confirmation.id).toStartWith("approval:");
      expect(next.confirmation.id).not.toBe(id);
      expect(requested.card).toEqual({
        kind: "tool-approval",
        id,
        toolCallId,
        toolName: "system_delete",
        summary: "Delete?",
        state: "approval-requested",
      });
    },
  );

  it("is absent from an output that does not ask", () => {
    expect(
      confirmationFrom({
        toolResult: {
          toolCallId: "call-1",
          toolName: "system_get",
          output: { success: true, data: {} },
        },
        args: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("a tool's result", () => {
  const resultFrom = (
    output: unknown,
    args?: Record<string, unknown>,
  ): ReturnType<typeof toolResultFrom> =>
    toolResultFrom({
      toolResult: { toolCallId: "call-1", toolName: "system_get", output },
      args,
      links: undefined,
    });

  it("keeps an unrecognized output by its tool name only", () => {
    expect(resultFrom("plain text", { id: "x" })).toEqual({
      result: { toolName: "system_get" },
      cards: [],
      sources: [],
    });
  });

  it("is absent for a cached repeat", () => {
    expect(
      resultFrom({ success: true, cached: true, data: { ok: true } }),
    ).toBeUndefined();
  });

  it("carries a tool error with its code", () => {
    expect(
      resultFrom(
        { success: false, error: "Missing", code: "not_found" },
        { id: "x" },
      ),
    ).toEqual({
      result: {
        toolName: "system_get",
        args: { id: "x" },
        error: { message: "Missing", code: "not_found" },
      },
      cards: [],
      sources: [],
    });
  });

  it("carries data, its job, its cards, and its sources", () => {
    const card = {
      kind: "actions",
      id: "actions:1",
      title: "Next",
      actions: [{ type: "event", id: "a:1", label: "Go", event: "GO" }],
    };
    const outcome = resultFrom({
      success: true,
      data: {
        jobId: "job-1",
        entityId: "fox",
        attachment: { mediaType: "image/png", url: "/a/fox.png" },
        entity: { id: "fox", entityType: "image", metadata: {} },
        cards: [card],
      },
    });

    expect(outcome?.result.jobId).toBe("job-1");
    expect(outcome?.result.data).toEqual(
      expect.objectContaining({ entityId: "fox" }),
    );
    expect(outcome?.cards.map((each) => each.id)).toEqual([
      "actions:1",
      "attachment:fox",
    ]);
    expect(outcome?.sources).toEqual([
      expect.objectContaining({
        citation: expect.objectContaining({ entityId: "fox" }),
      }),
    ]);
  });

  // Whatever a body opens with is text, never a header to cut from its quote.
  const bodies = [
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ] as const;
  const excerptOf = (
    outcome: ReturnType<typeof toolResultFrom>,
  ): string | undefined => outcome?.sources[0]?.citation.excerpt;

  it.each(bodies)(
    "quotes a body read alone that opens with %s whole",
    (_case, body) => {
      const outcome = toolResultFrom({
        toolResult: {
          toolCallId: "call-1",
          toolName: "system_get",
          output: {
            success: true,
            data: {
              entity: { id: "a-note", entityType: "note", content: body },
            },
          },
        },
        args: { entityType: "note", id: "a-note", part: "body" },
        links: undefined,
      });

      expect(excerptOf(outcome)).toBe(body);
    },
  );

  it.each(bodies)(
    "quotes a search hit of a type read as its body that opens with %s whole",
    (_case, body) => {
      const outcome = toolResultFrom({
        toolResult: {
          toolCallId: "call-1",
          toolName: "system_search",
          output: {
            success: true,
            data: {
              results: [
                {
                  entity: {
                    id: "a-note",
                    entityType: "note",
                    content: body,
                    metadata: {},
                  },
                },
              ],
            },
          },
        },
        args: { query: "anything", scope: { kind: "all" } },
        links: undefined,
        readForm: () => "body",
      });

      expect(excerptOf(outcome)).toBe(body);
    },
  );

  it("has no data when a success carries none", () => {
    expect(resultFrom({ success: true }, { id: "x" })).toEqual({
      result: { toolName: "system_get", args: { id: "x" } },
      cards: [],
      sources: [],
    });
  });
});

describe("an answer's sources", () => {
  const hit = (
    id: string,
    title: string,
    score: number,
    excerpt?: string,
  ): unknown => ({
    excerpt,
    entity: {
      id,
      entityType: id.startsWith("note") ? "note" : "post",
      metadata: { title },
    },
    score,
  });
  const steps = [
    {
      toolCalls: [{ toolCallId: "s", toolName: "system_search", input: {} }],
      toolResults: [
        {
          toolCallId: "s",
          toolName: "system_search",
          output: {
            success: true,
            data: {
              results: [
                hit("note-a", "Institutional memory", 0.9),
                hit(
                  "note-b",
                  "Writing sample",
                  0.85,
                  "Reconsider if the cheaper supplier starts answering calls on Saturdays.",
                ),
                hit("note-c", "Analysis notes", 0.8),
                hit(
                  "a-colleague-without-context",
                  "A Colleague Without Context",
                  0.7,
                ),
                hit("heroics", "Heroics Are Not Infrastructure", 0.6),
              ],
            },
          },
        },
      ],
    },
    {
      toolCalls: [{ toolCallId: "g", toolName: "system_get", input: {} }],
      toolResults: [
        {
          toolCallId: "g",
          toolName: "system_get",
          output: {
            success: true,
            data: {
              entity: {
                id: "read-directly",
                entityType: "post",
                metadata: { title: "Read Directly" },
              },
            },
          },
        },
      ],
    },
  ];
  const sourceIds = (text?: string): string[] =>
    extractToolResults(steps, text).cards.flatMap((card) =>
      card.kind === "sources" ? card.sources.map((source) => source.id) : [],
    );

  it("are the results the answer names, however they scored, and what it read directly", () => {
    expect(
      sourceIds(
        "Start with **A Colleague without context**, then heroics are not infrastructure.",
      ),
    ).toEqual([
      "post:a-colleague-without-context",
      "post:heroics",
      "post:read-directly",
    ]);
  });

  it("include a result whose page the answer links, though it names another title", () => {
    const links = {
      isCitable: (): boolean => true,
      urlFor: (entityType: string, slug: string): string =>
        `/${entityType}s/${slug}`,
      siteBaseUrl: "example.com",
    };
    const linked = (text: string): string[] =>
      extractToolResults(steps, text, links).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );

    expect(
      linked(
        "Read [the piece on heroics](/posts/heroics) or https://example.com/notes/note-c.",
      ),
    ).toEqual(["note:note-c", "post:heroics", "post:read-directly"]);
    expect(linked("See /posts/heroics-revisited and /posts.")).toEqual(
      linked("A general answer."),
    );
  });

  it("prefer a quoted passage to unrelated high scores without losing other citations", () => {
    expect(
      sourceIds(
        "Only if the **cheaper supplier** starts answering calls on Saturdays!",
      ),
    ).toEqual(["note:note-b", "post:read-directly"]);
    expect(
      sourceIds(
        "Analysis notes: supplier starts answering calls on Saturdays.",
      ),
    ).toEqual(["note:note-b", "note:note-c", "post:read-directly"]);
    expect(
      sourceIds("The cheaper supplier starts answering tomorrow."),
    ).toEqual(sourceIds());
  });

  it("fall back to the best-scored results when the answer names none", () => {
    expect(sourceIds("A general answer.")).toEqual([
      "note:note-a",
      "note:note-b",
      "note:note-c",
      "post:read-directly",
    ]);
    expect(sourceIds()).toEqual(sourceIds("A general answer."));
  });

  it("keeps broad fallback hits about the named subject, not a similar detail about someone else", () => {
    const call = { toolName: "system_search", toolCallId: "first" };
    const other = { ...call, toolCallId: "second" };
    const ids = (
      answer: string,
      query = "Beacon gallery opening hours",
      kind = "all",
    ): string[] => {
      const results = [
        hit("note-one", "Beacon Gallery — summer", 0.66),
        hit(
          "note-two",
          "Holiday schedule",
          0.64,
          "The gallery closes for holidays.",
        ),
        hit(
          "note-three",
          "Museum annex hours",
          0.63,
          "Admission starts at ten on weekdays.",
        ),
      ];
      return extractToolResults(
        [
          {
            toolCalls: [
              { ...call, input: { query, scope: { kind } } },
              { ...other, input: { query: "parking", scope: { kind: "all" } } },
            ],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
              {
                ...other,
                output: {
                  success: true,
                  data: { results: [hit("note-four", "Parking", 0.62)] },
                },
              },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    };
    const reply = "The **Beacon Gallery** opening time isn't stated.";
    expect(ids(reply)).toEqual([
      "note:note-one",
      "note:note-two",
      "note:note-four",
    ]);
    const all = ids("No hours are given.");
    expect(all).toHaveLength(4);
    expect(ids(reply, "opening times")).toEqual(all);
    expect(ids(reply, "Beacon Gallery", "type")).toEqual(all);
    expect(
      ids(
        `${reply} Neither is the Museum annex time.`,
        "Beacon Gallery and Museum annex",
      ),
    ).toEqual(all);
    expect(ids(`${reply} See Museum annex hours.`)).toEqual([
      "note:note-three",
    ]);
    expect(ids(`${reply} Admission starts at ten on weekdays.`)).toEqual([
      "note:note-three",
    ]);
  });

  it("recognizes an adjacent pair inside a prose title and keeps a second named topic", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const results = [
      hit("note-walk", "The guide for the bird walk is at the old hide", 0.61),
      hit("note-club", "Meet by the flag for the river cleanup", 0.59),
      hit("note-tour", "The footbridge opens at nine", 0.58),
    ];
    const ids = (query: string, answer: string): string[] =>
      extractToolResults(
        [
          {
            toolCalls: [{ ...call, input: { query, scope: { kind: "all" } } }],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    const answer = "The bird walk time is not stated.";
    expect(ids("bird walk time guide", answer)).toEqual(["note:note-walk"]);
    // A short quote corroborates the topic without being an explicit citation.
    const directions = "The guide is at the old hide.";
    expect(ids("bird walk time guide", directions)).toEqual(["note:note-walk"]);
    expect(ids("time guide", directions)).toHaveLength(3);
    expect(ids("bird walk time guide", "At the old hide.")).toHaveLength(3);
    expect(
      ids(
        "bird walk and river cleanup",
        `${answer} Neither is the river cleanup time.`,
      ),
    ).toEqual(["note:note-walk", "note:note-club"]);
    expect(ids("bird and walk", answer)).toHaveLength(3);
    expect(
      ids("bird walk", "Ask the bird watchers before the walk."),
    ).toHaveLength(3);
    expect(ids("bird walk", `${answer} The footbridge opens at nine.`)).toEqual(
      ["note:note-tour"],
    );
  });

  it("does not back an exact note topic with a distant match for just its category", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const ids = (query: string, answer: string, score = 0.56): string[] => {
      const results = [
        hit("note-a", `Meet at the door for the ${query} tomorrow`, 0.88),
        hit("note-b", "The drawing workshop is by the door", score),
        hit("note-c", "Weather update", 0.55, `Bring a coat for the ${query}.`),
      ];
      return extractToolResults(
        [
          {
            toolCalls: [{ ...call, input: { query, scope: { kind: "all" } } }],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    };
    const reply = "Meet at the door for the pottery workshop tomorrow.";
    const expected = ["note:note-a", "note:note-c"];
    const answer = "The pottery workshop meets at the door.";
    expect(ids("pottery workshop", answer)).toEqual(expected);
    expect(ids("naailes", "De naailes is bij de deur.")).toEqual(expected);
    expect(ids("pottery workshop", answer, 0.87)).toHaveLength(3);
    expect(ids("naailes", "Bij de deur.")).toHaveLength(3);
    expect(
      ids("pottery workshop", `${answer} The drawing workshop is by the door.`),
    ).toEqual(["note:note-b"]);
    expect(ids("pottery workshop", reply)).toEqual(["note:note-a"]);
  });

  it("matches a list of values to its evidence even without a topic in the reply", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const results = [
      hit("note-a", "Open day", 0.64, "Meet at 8:10 by the red door."),
      hit("note-b", "Entry", 0.6, "The fee is $5. Bring gloves."),
      hit("other", "Archive", 0.59, "The exhibition closes at 5:20."),
    ];
    const ids = (answer: string): string[] =>
      extractToolResults(
        [
          {
            toolCalls: [
              { ...call, input: { query: "open day", scope: { kind: "all" } } },
            ],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    const details = "- **When**: 8:10\n- Where: by the red door";
    expect(ids(details)).toEqual(["note:note-a"]);
    expect(ids(`${details}\n- Cost: $5`)).toEqual([
      "note:note-a",
      "note:note-b",
    ]);
    expect(ids(`${details}\n- See: Archive`)).toEqual(["post:other"]);
    expect(ids("- Time: 8:10\n- Location: not stated")).toHaveLength(3);
    expect(ids("- Where: by the red door\n- Color: red")).toHaveLength(3);
    expect(ids(`${details}\nCheck the older records too.`)).toHaveLength(3);

    // A time component is not a separate value, but an independent fact
    // supplied only by the second note still warrants a source.
    results[1] = hit("note-b", "Travel", 0.6, "Use bus 8.");
    expect(ids(`${details}\n- Bus: 8`)).toEqual(["note:note-a", "note:note-b"]);
    results[0] = hit(
      "note-a",
      "Open day",
      0.64,
      "Doors open at 8. Meet at 8:10 by the red door.",
    );
    expect(ids(`${details}\n- Doors: 8`)).toEqual(["note:note-a"]);
    expect(ids(`${details}\n- Bus: 8`)).toEqual(["note:note-a", "note:note-b"]);
    expect(ids(`${details}\n- Doors: 8\n- See: Travel`)).toEqual([
      "note:note-b",
    ]);
    results[1] = hit("note-b", "Open day travel", 0.6, "Use bus 8.");
    expect(ids(`${details}\n- Bus: 8`)).toEqual(["note:note-a", "note:note-b"]);
  });

  it("checks the short note the model saw, even when a search preview stops before the fee", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const excerpt = "The workshop starts at 9:40 in the basement...";
    const content =
      "The workshop starts at 9:40 in the basement. Admission is €22. Bring a tripod.";
    const results = [
      {
        entity: {
          id: "film",
          entityType: "note",
          metadata: { title: "Film workshop" },
          content,
        },
        excerpt,
        score: 0.8,
      },
      hit("note-2", "Art class", 0.7, "Admission is €32."),
    ];
    const ids = (text: string): string[] =>
      extractToolResults(
        [
          {
            toolCalls: [
              {
                ...call,
                input: { query: "film workshop", scope: { kind: "all" } },
              },
            ],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        text,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    expect(ids("- Bring: a tripod\n- Fee: €22")).toEqual(["note:film"]);
    expect(ids("- Tijd: 9:40\n- Plek: kelder\n- Prijs: €22")).toEqual([
      "note:film",
    ]);
    expect(ids("- Tijd: 9:40\n- Prijs: €32")).toHaveLength(2);
    expect(ids("- Tijd: 9:40\n- Deur: 22")).toHaveLength(2);
    expect(
      ids("- Tijd: 9:40\n- Plek: kelder\n- Prijs: €22\n- See: Art class"),
    ).toEqual(["note:note-2"]);
  });

  it("checks clock and price together when the named activity is just below another note", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const details =
      "- Time: 8:20\n- Place: by the red pump\n- Teacher: not stated\n- Cost: £14";
    const ids = (
      answer: string,
      score = 0.598,
      query = "repair clinic time and cost",
      extra: unknown[] = [],
    ): string[] => {
      const results = [
        hit(
          "note-a",
          "Welding",
          0.6,
          "The welding lesson starts at 11:20. It costs €38.",
        ),
        ...extra,
        hit(
          "note-b",
          "Repairs",
          score,
          "The repair clinic starts at 8:20 by the red pump. The fee is £14.",
        ),
        hit("note-c", "Workshop", 0.57, "Bring a tripod."),
      ];
      return extractToolResults(
        [
          {
            toolCalls: [{ ...call, input: { query, scope: { kind: "all" } } }],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    };
    expect(ids(details)).toEqual(["note:note-b"]);
    const questions =
      "- Wanneer begint de les? 8:20\n- Waar? Bij de rode pomp\n- Hoeveel kost het? £14";
    expect(ids(questions)).toEqual(["note:note-b"]);
    expect(ids(questions.replace("£14", "£140"))).toHaveLength(3);
    expect(ids(`${questions}\n- What to bring? a tripod`)).toEqual([
      "note:note-b",
      "note:note-c",
    ]);
    expect(ids(`${details}\n- Bring: a tripod`)).toEqual([
      "note:note-b",
      "note:note-c",
    ]);
    expect(ids(`${details}\n- See: Welding`)).toEqual(["note:note-a"]);
    expect(ids(details.replace("£14", "£4"))).toHaveLength(3);
    // Do not hide evidence that the answer actually used a different note.
    expect(ids("- Start: 11:20\n- Cost: €38")).toEqual(["note:note-a"]);
    expect(
      ids("- Start: 11:20\n- Cost: €38\n- Place: by the red pump"),
    ).toEqual(["note:note-a", "note:note-b"]);
    expect(ids(details, 0.56)).toHaveLength(3);
    expect(ids(details, 0.598, "start time and cost")).toHaveLength(3);
    expect(
      ids(details, 0.598, "repair clinic", [
        hit("note-d", "Dance class", 0.599, "Bring a friend."),
        hit("note-e", "Concert", 0.599, "Admission costs £18."),
      ]),
    ).toEqual(["note:note-b"]);
    expect(
      ids(details, 0.598, "repair clinic", [
        hit(
          "note-d",
          "Second clinic",
          0.599,
          "The repair clinic starts at 10:00.",
        ),
      ]),
    ).toHaveLength(3);
  });

  it("can attribute a named note just below a near-tied unrelated note", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const ids = (
      score: number,
      answer: string,
      extra: unknown[] = [],
      query = "rehearsal time",
    ): string[] => {
      const results = [
        hit("note-a", "The dance class meets on Mondays", 0.61),
        ...extra,
        hit("note-b", "The rehearsal is by the stage", score),
        hit("note-c", "Concert tickets", 0.55),
      ];
      return extractToolResults(
        [
          {
            toolCalls: [
              {
                ...call,
                input: { query, scope: { kind: "all" } },
              },
            ],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    };
    const short = "De spinles begint naast het hek. De les kost €19.";
    const query = "spinles start tijd en locatie en kostprijs";
    // The verb in a repeated “activity starts” pair is not a second topic.
    expect(
      ids(
        0.55,
        short,
        [
          hit(
            "note-s",
            "De boerderij opent om 8 uur. De spinles begint naast het hek",
            0.612,
          ),
          hit("note-z", "De zwemwedstrijd begint om 9 uur", 0.608),
        ],
        "spinles begint tijd en locatie",
      ),
    ).toEqual(["note:note-s"]);
    expect(
      ids(
        0.55,
        short,
        [
          hit(
            "note-s",
            "De boerderij opent om 8 uur. De spinles begint naast het hek",
            0.608,
          ),
        ],
        query,
      ),
    ).toEqual(["note:note-s"]);
    expect(
      ids(0.55, short, [hit("note-s", "De spinles in mei", 0.608)], query),
    ).toHaveLength(3);
    const answer = "No rehearsal time is given.";
    expect(ids(0.608, answer)).toEqual(["note:note-b"]);
    const close = [
      hit("note-d", "Choir performance", 0.609),
      hit("note-e", "River cleanup", 0.609),
      hit("note-f", "Reading club", 0.609),
    ];
    // The named note can be in the tool result but outside the three chips.
    expect(ids(0.608, answer, close)).toEqual(["note:note-b"]);
    expect(ids(0.59, answer, close)).toEqual([
      "note:note-a",
      "note:note-d",
      "note:note-e",
    ]);
    expect(ids(0.608, "No time is given.")).toHaveLength(3);
    expect(ids(0.59, answer)).toHaveLength(3);
    expect(ids(0.608, `${answer} The dance class meets on Mondays.`)).toEqual([
      "note:note-a",
    ]);
  });

  it("keeps a short quoted detail about the named topic alongside an explicitly cited update", () => {
    const call = { toolName: "system_search", toolCallId: "trip" };
    const detail = "We meet at Gate B before lunch.";
    const results = [
      hit("note-old", "Rail excursion plan", 0.69, detail),
      hit("note-new", "Rail excursion update", 0.67, "Use Gate D instead."),
      hit("note-other", "Bus excursion plan", 0.65, detail),
    ];
    const ids = (answer: string): string[] =>
      extractToolResults(
        [
          {
            toolCalls: [
              {
                ...call,
                input: {
                  query: "rail excursion meeting point",
                  scope: { kind: "all" },
                },
              },
            ],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    const update = "The rail excursion update says to use Gate D.";
    expect(ids(update)).toEqual(["note:note-new"]);
    expect(ids(`${update} No longer at Gate B before lunch.`)).toEqual([
      "note:note-old",
      "note:note-new",
    ]);
    expect(ids(`${update} Not Gate B before lunch.`)).toEqual([
      "note:note-new",
    ]);
  });

  it("recognizes a whole topic word inside a prose title without matching substrings", () => {
    const call = { toolName: "system_search", toolCallId: "s" };
    const results = [
      hit("note-a", "Notre comptable répond le vendredi", 0.86),
      hit("note-b", "Téléphone", 0.63, "Appelez la comptable au bureau."),
      hit(
        "note-c",
        "Contacts du théâtre",
        0.62,
        "Liste des cabinets comptables de la région.",
      ),
    ];
    const ids = (query: string, answer: string): string[] =>
      extractToolResults(
        [
          {
            toolCalls: [{ ...call, input: { query, scope: { kind: "all" } } }],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    const answer = "Le numéro de la **comptable** est indiqué.";
    expect(ids("comptable", answer)).toEqual(["note:note-a", "note:note-b"]);
    expect(ids("comptables", answer)).toHaveLength(3);
    expect(ids("comptable", "Le numéro est indiqué.")).toHaveLength(3);
    expect(ids("comptable", `${answer} Voir Contacts du théâtre.`)).toEqual([
      "note:note-c",
    ]);
  });

  it("does not cite incidental identity matches by rank alone in a broad search", () => {
    const profile = {
      entity: {
        entityType: "anchor-profile",
        id: "owner",
        metadata: { title: "Owner profile" },
      },
      score: 0.9,
    };
    const character = {
      entity: {
        entityType: "brain-character",
        id: "voice",
        metadata: { title: "Brain voice" },
      },
      score: 0.7,
    };
    const ids = (answer: string, typed = false): string[] => {
      const scope = typed
        ? { kind: "type", entityType: "anchor-profile" }
        : { kind: "all" };
      const results = typed
        ? [profile]
        : [profile, hit("note-b", "Order terms", 0.8), character];
      const call = { toolName: "system_search", toolCallId: "s" };
      return extractToolResults(
        [
          {
            toolCalls: [{ ...call, input: { scope } }],
            toolResults: [
              { ...call, output: { success: true, data: { results } } },
            ],
          },
        ],
        answer,
      ).cards.flatMap((card) =>
        card.kind === "sources" ? card.sources.map((source) => source.id) : [],
      );
    };
    expect(ids("The deposit isn't recorded.")).toEqual(["note:note-b"]);
    expect(ids("See Owner profile and Brain voice.")).toEqual([
      "anchor-profile:owner",
      "brain-character:voice",
    ]);
    expect(ids("I found one entry.", true)).toEqual(["anchor-profile:owner"]);
  });

  it("keep the sources a tool attributes itself, with their brains", () => {
    const cards = extractToolResults(
      [
        {
          toolCalls: [{ toolCallId: "n", toolName: "network_ask", input: {} }],
          toolResults: [
            {
              toolCallId: "n",
              toolName: "network_ask",
              output: {
                success: true,
                data: {
                  answers: [],
                  sources: [
                    {
                      id: "agent:jo.example",
                      title: "Jo",
                      source: "agent",
                      url: "https://jo.example",
                      brain: { name: "Jo", url: "https://jo.example" },
                    },
                    { title: "not a citation" },
                  ],
                },
              },
            },
          ],
        },
      ],
      "Jo says to start with the soil.",
    ).cards;
    expect(cards).toEqual([
      {
        kind: "sources",
        id: "sources:tool-results",
        title: "Retrieved sources",
        sources: [
          {
            id: "agent:jo.example",
            title: "Jo",
            source: "agent",
            url: "https://jo.example",
            brain: { name: "Jo", url: "https://jo.example" },
          },
        ],
      },
    ]);
  });
});

describe("buildAgentContactCandidates", () => {
  it("builds typed agent_connect candidates from agent not-saved rejections", () => {
    const candidates = buildAgentContactCandidates([
      {
        toolName: "agent_call",
        args: { agent: "save-it-regression.example" },
        error: {
          message:
            "Agent save-it-regression.example is not in your directory. Add it first.",
          code: "agent_not_saved",
        },
      },
    ]);

    expect(candidates).toEqual([
      { source: { kind: "url", url: "save-it-regression.example" } },
    ]);

    const context = buildAgentContactCandidateContext(candidates);
    expect(context).toContain("Internal agent contact candidates");
    expect(context).toContain("agent_connect candidate args");
    expect(context).toContain("save-it-regression.example");
    expect(context).not.toContain("If the prior conversation turn");
  });

  it("builds typed agent_connect candidates from failed exact-domain verification", () => {
    const candidates = buildAgentContactCandidates([
      {
        toolName: "agent_call",
        args: { agent: "verify-failed.example" },
        error: {
          message: "Could not verify an A2A Agent Card",
          code: "agent_card_unavailable",
        },
      },
    ]);

    expect(candidates).toEqual([
      { source: { kind: "url", url: "verify-failed.example" } },
    ]);
  });

  it("builds typed agent_connect candidates from successful one-shot agent calls", () => {
    const candidates = buildAgentContactCandidates([
      {
        toolName: "agent_call",
        args: { agent: "one-shot.example" },
        data: {
          state: "completed",
          response: "hello",
          agentCall: { mode: "one-shot", agent: "one-shot.example" },
          agentContactCandidate: {
            source: { kind: "url", url: "one-shot.example" },
          },
        },
      },
    ]);

    expect(candidates).toEqual([
      { source: { kind: "url", url: "one-shot.example" } },
    ]);
  });

  it("does not build candidates for approved, archived, or saved-call results", () => {
    const candidates = buildAgentContactCandidates([
      {
        toolName: "agent_call",
        args: { agent: "old.io" },
        error: { message: "Approve it first", code: "agent_not_approved" },
      },
      {
        toolName: "agent_call",
        args: { agent: "archived.io" },
        error: { message: "Archived", code: "agent_archived" },
      },
      {
        toolName: "agent_call",
        args: { agent: "yeehaa.io" },
        data: { state: "completed", response: "hello" },
      },
    ]);

    expect(candidates).toEqual([]);
  });
});

describe("buildEntityMemoryRefs", () => {
  it("records updated entity ids from confirmed update results", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_update",
        args: { entityType: "note", id: "rizom-note" },
        data: { updated: "rizom-note" },
      },
    ]);

    expect(refs).toEqual([
      { entityType: "note", entityId: "rizom-note", operation: "updated" },
    ]);
  });

  it("records created entity ids with stable operation, title, and status", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_create",
        args: { entityType: "social-post", title: "LinkedIn draft" },
        data: { entityId: "linkedin-post", status: "generating" },
      },
    ]);

    expect(refs).toEqual([
      {
        entityType: "social-post",
        entityId: "linkedin-post",
        operation: "created",
        title: "LinkedIn draft",
        status: "generating",
      },
    ]);
  });

  it("lists every entity created in a turn as structured refs", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_create",
        args: { entityType: "link" },
        data: { entityId: "page-one", status: "pending" },
      },
      {
        toolName: "system_create",
        args: { entityType: "link" },
        data: { entityId: "page-two", status: "pending" },
      },
    ]);

    expect(refs).toEqual([
      {
        entityType: "link",
        entityId: "page-one",
        operation: "created",
        status: "pending",
      },
      {
        entityType: "link",
        entityId: "page-two",
        operation: "created",
        status: "pending",
      },
    ]);
  });

  it("surfaces pending placeholders so they are addressable before enrichment", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_create",
        args: { entityType: "document" },
        data: { entityId: "draft-doc", status: "pending" },
      },
    ]);

    expect(refs).toEqual([
      {
        entityType: "document",
        entityId: "draft-doc",
        operation: "created",
        status: "pending",
      },
    ]);
  });

  it("does not repeat an entity id touched more than once in a turn", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_create",
        args: { entityType: "link" },
        data: { entityId: "page-one", status: "pending" },
      },
      {
        toolName: "system_update",
        args: { entityType: "link", id: "page-one" },
        data: { updated: "page-one" },
      },
    ]);

    expect(refs).toHaveLength(1);
    expect(refs[0]?.entityId).toBe("page-one");
  });
});

describe("buildEntityMemoryContext", () => {
  it("builds model-only context with follow-up target guidance", () => {
    const context = buildEntityMemoryContext([
      { entityType: "note", entityId: "rizom-note", operation: "updated" },
      {
        entityType: "social-post",
        entityId: "linkedin-post",
        operation: "created",
        status: "generating",
      },
    ]);

    expect(context).toContain("Internal entity refs");
    expect(context).toContain("canonical entityId");
    expect(context).toContain("Do not derive or rewrite IDs from titles");
    expect(context).toContain("cover-image generation");
    expect(context).toContain("entityType: note; entityId: rizom-note");
    expect(context).toContain(
      "entityType: social-post; entityId: linkedin-post",
    );
    expect(context).toContain("status: generating");
    expect(context).not.toContain("Entities affected this turn");
    expect(context).not.toContain("Reference these IDs directly");
  });

  it("records listed entity ids for list-detail follow-ups", () => {
    const refs = buildEntityMemoryRefs([
      {
        toolName: "system_list",
        args: { entityType: "post" },
        data: {
          entities: [
            {
              id: "knowledge-flow-systems",
              entityType: "post",
              metadata: {
                title: "Knowledge Flow Systems",
                status: "published",
              },
            },
            {
              id: "ai-and-knowledge-work",
              entityType: "post",
              metadata: { title: "AI and Knowledge Work" },
            },
          ],
          count: 2,
        },
      },
    ]);

    expect(refs).toEqual([
      {
        entityType: "post",
        entityId: "knowledge-flow-systems",
        operation: "listed",
        listIndex: 1,
        title: "Knowledge Flow Systems",
        status: "published",
      },
      {
        entityType: "post",
        entityId: "ai-and-knowledge-work",
        operation: "listed",
        listIndex: 2,
        title: "AI and Knowledge Work",
      },
    ]);

    const context = buildEntityMemoryContext(refs);
    expect(context).toContain("Internal entity refs");
    expect(context).toContain(
      "entityType: post; entityId: knowledge-flow-systems",
    );
    expect(context).toContain("item 1");
    expect(context).toContain("Knowledge Flow Systems");
    expect(context).toContain(
      "entityType: post; entityId: ai-and-knowledge-work",
    );
    expect(context).not.toContain("Entities listed this turn");
  });
});

describe("a retrieved source as the site shows it", () => {
  const search = (
    entity: Record<string, unknown>,
  ): Parameters<typeof extractToolResults>[0] => [
    {
      toolCalls: [{ toolCallId: "s", toolName: "system_search", input: {} }],
      toolResults: [
        {
          toolCallId: "s",
          toolName: "system_search",
          output: {
            success: true,
            data: { results: [{ entity, score: 0.8 }] },
          },
        },
      ],
    },
  ];
  const links = {
    isCitable: (entityType: string): boolean => entityType === "book-section",
    urlFor: (_entityType: string, slug: string): string => `/books/${slug}`,
    siteBaseUrl: "friedrich.rizom.ai",
  };
  const sourcesOf = (
    entity: Record<string, unknown>,
  ): Array<{ title?: string | undefined; url?: string | undefined }> =>
    extractToolResults(search(entity), undefined, links).cards.flatMap(
      (card) => (card.kind === "sources" ? card.sources : []),
    );

  it("cites a section by the name its page carries, linked to that page", () => {
    expect(
      sourcesOf({
        id: "ecce-homo:00006-warum-ich-so-weise-bin:00008-3",
        entityType: "book-section",
        metadata: { title: "3", pageTitle: "EH-Weise-3", slug: "ecce-homo/8" },
      }),
    ).toMatchObject([
      {
        title: "EH-Weise-3",
        url: "https://friedrich.rizom.ai/books/ecce-homo/8",
      },
    ]);
  });

  it("does not link a type the site does not cite", () => {
    const [source] = sourcesOf({
      id: "ecce-homo",
      entityType: "book",
      metadata: { title: "Ecce homo", slug: "ecce-homo" },
    });
    expect(source?.title).toBe("Ecce homo");
    expect(source?.url).toBeUndefined();
  });

  it("shows a source without a link when its recorded address is not a web page", () => {
    const recorded = (url: string): Record<string, unknown> => ({
      id: "venue",
      entityType: "discussion",
      metadata: { title: "Venue", url },
    });
    for (const url of ["example.com/a", "/posts/a", "javascript:alert(1)"]) {
      const [source] = sourcesOf(recorded(url));
      expect(source?.title).toBe("Venue");
      expect(source?.url).toBeUndefined();
    }
    expect(sourcesOf(recorded("https://example.com/a"))).toMatchObject([
      { url: "https://example.com/a" },
    ]);
  });

  it("links the site's page when the recorded address is not a web page", () => {
    expect(
      sourcesOf({
        id: "ecce-homo:8",
        entityType: "book-section",
        metadata: { title: "3", slug: "ecce-homo/8", url: "ecce-homo/8" },
      }),
    ).toMatchObject([{ url: "https://friedrich.rizom.ai/books/ecce-homo/8" }]);
  });
});

describe("a source's excerpt", () => {
  it("never cites playbook instructions, even beside real sources", () => {
    const run = {
      id: "run",
      source: "active-playbook",
      content: "Private workflow instructions",
    };
    expect(buildSourcesCardFromContextItems([run])).toBeUndefined();
    const card = buildSourcesCardFromContextItems([
      run,
      { id: "note", source: "note", content: "First frost" },
    ]);
    expect(card).toMatchObject({
      sources: [{ id: "note", excerpt: "First frost" }],
    });
  });

  it("is the text of a source read directly, without its frontmatter", () => {
    const [source] = extractToolResults([
      {
        toolCalls: [{ toolCallId: "g", toolName: "system_get", input: {} }],
        toolResults: [
          {
            toolCallId: "g",
            toolName: "system_get",
            output: {
              success: true,
              data: {
                entity: {
                  id: "ecce-homo:00046-also-sprach-zarathustra:00051-6",
                  entityType: "book-section",
                  content:
                    "---\ntitle: '6'\nbook: ecce-homo\nsection: EH-ZA-6\n---\nDer Text des Abschnitts.",
                  metadata: { title: "6", pageTitle: "EH-ZA-6" },
                },
              },
            },
          },
        ],
      },
    ]).cards.flatMap((card) => (card.kind === "sources" ? card.sources : []));

    expect(source?.excerpt).toBe("Der Text des Abschnitts.");
  });

  it("is absent for a source whose content is all frontmatter", () => {
    const [source] = extractToolResults([
      {
        toolCalls: [{ toolCallId: "g", toolName: "system_get", input: {} }],
        toolResults: [
          {
            toolCallId: "g",
            toolName: "system_get",
            output: {
              success: true,
              data: {
                entity: {
                  id: "style-guide",
                  entityType: "style-guide",
                  content:
                    "---\nname: Rizom\nvoice:\n  summary: Direct\n---\n\n",
                  metadata: {},
                },
              },
            },
          },
        ],
      },
    ]).cards.flatMap((card) => (card.kind === "sources" ? card.sources : []));

    expect(source?.id).toBe("style-guide:style-guide");
    expect(source?.excerpt).toBeUndefined();
  });

  it("is absent for a retrieved context item with only whitespace", () => {
    const card = buildSourcesCardFromContextItems([
      { id: "blank", source: "agent-context", content: "  \n" },
    ]);
    const [source] = card?.kind === "sources" ? card.sources : [];

    expect(source?.id).toBe("blank");
    expect(source?.excerpt).toBeUndefined();
  });
});

describe("a source's link", () => {
  const notPages = [
    "javascript:alert(1)",
    "/posts/a",
    "data:text/html,<script>alert(1)</script>",
  ];
  const fromTool = (
    url: string,
  ): Array<{ id: string; url?: string | undefined }> =>
    extractToolResults(
      [
        {
          toolCalls: [{ toolCallId: "t", toolName: "peer_tool", input: {} }],
          toolResults: [
            {
              toolCallId: "t",
              toolName: "peer_tool",
              output: {
                success: true,
                data: {
                  sources: [{ id: "page", title: "Page", source: "web", url }],
                },
              },
            },
          ],
        },
      ],
      "An answer.",
    ).cards.flatMap((card) => (card.kind === "sources" ? card.sources : []));
  const fromContext = (
    url: string,
  ): Array<{ id: string; url?: string | undefined }> => {
    const card = buildSourcesCardFromContextItems([
      { id: "page", source: "web", content: "Text", provenance: { url } },
    ]);
    return card?.kind === "sources" ? card.sources : [];
  };

  it("is left off a tool's own source that is not a web page", () => {
    for (const url of notPages) {
      const [source] = fromTool(url);
      expect(source?.id).toBe("page");
      expect(source?.url).toBeUndefined();
    }
  });

  it("is left off a retrieved context item that is not a web page", () => {
    for (const url of notPages) {
      const [source] = fromContext(url);
      expect(source?.id).toBe("page");
      expect(source?.url).toBeUndefined();
    }
  });

  it("keeps an https address unchanged", () => {
    const url = "https://example.com/posts/a?b=1#c";
    expect(fromTool(url)).toMatchObject([{ url }]);
    expect(fromContext(url)).toMatchObject([{ url }]);
  });
});
