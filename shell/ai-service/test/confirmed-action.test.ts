import { describe, expect, test } from "bun:test";
import { buildConfirmedActionResult } from "../src/confirmed-action";
import { z } from "@brains/utils/zod";
import type { PendingConfirmation } from "../src/agent-types";

const pending: PendingConfirmation = {
  id: "approval-1",
  toolCallId: "call-1",
  toolName: "system_update",
  summary: 'Update "My Note"?',
  args: {
    entityType: "note",
    id: "my-note",
    confirmed: true,
    confirmationToken: "token-1",
    contentHash: "hash-1",
  },
};

describe("buildConfirmedActionResult", () => {
  test("reports success and records structured entity memory refs", () => {
    const result = buildConfirmedActionResult(pending, {
      success: true,
      data: { entityId: "my-note", status: "updated" },
    });

    expect(result.resultText).toBe('Completed: Update "My Note"');
    // Recorded as any turn's tool result is: what the tool returned as data.
    expect(result.toolResult).toEqual({
      toolName: "system_update",
      data: { entityId: "my-note", status: "updated" },
      args: z.record(z.string(), z.unknown()).parse(pending.args),
    });
    expect(result.entityMemoryRefs).toEqual([
      {
        entityType: "note",
        entityId: "my-note",
        operation: "created",
        status: "updated",
      },
    ]);

    const approvalCard = result.cards[0];
    expect(approvalCard).toMatchObject({
      kind: "tool-approval",
      id: "approval-1",
      toolCallId: "call-1",
      toolName: "system_update",
      summary: 'Update "My Note"?',
      state: "output-available",
    });
  });

  test.each(["skipped", "failed"])(
    "a %s item is not a completed change",
    (status) => {
      const message = "The record changed. Review it again.";
      const result = buildConfirmedActionResult(
        {
          ...pending,
          summary: "Change the deadline?",
          completionSummary: "Deadline changed.",
        },
        {
          success: true,
          data: {
            done: 0,
            skipped: Number(status === "skipped"),
            failed: Number(status === "failed"),
            results: [{ item: 1, status, message }],
          },
          completionDetail: `1 ${status}.\nItem 1: ${message}`,
        },
      );
      expect(result.resultText).toBe(
        `Failed: Change the deadline\n\n${message}`,
      );
      expect(result.cards[0]).toMatchObject({
        state: "output-error",
        error: message,
      });
    },
  );

  test("shows what the action verified after its completion", () => {
    const result = buildConfirmedActionResult(pending, {
      success: true,
      data: { updated: "my-note" },
      completionDetail: "Stored now:\n> Review cadence: weekly.",
    });

    expect(result.resultText).toBe(
      'Completed: Update "My Note"\n\nStored now:\n> Review cadence: weekly.',
    );
  });

  test("strips internal confirmation fields from the approval card input", () => {
    const result = buildConfirmedActionResult(pending, {
      success: true,
      data: { status: "updated" },
    });

    const approvalCard = result.cards[0];
    expect(approvalCard).toMatchObject({
      input: { entityType: "note", id: "my-note" },
    });
  });

  test("reports failure with the tool error and no memory refs", () => {
    const result = buildConfirmedActionResult(pending, {
      success: false,
      error: "boom",
    });

    expect(result.resultText).toBe('Failed: Update "My Note"\n\nboom');
    expect(result.toolResult).toEqual({
      toolName: "system_update",
      error: { message: "boom" },
      args: z.record(z.string(), z.unknown()).parse(pending.args),
    });
    expect(result.entityMemoryRefs).toEqual([]);
    expect(result.cards[0]).toMatchObject({
      state: "output-error",
      error: "boom",
    });
  });

  test("falls back to the message field for failure details", () => {
    const result = buildConfirmedActionResult(pending, {
      success: false,
      message: "not allowed",
    });

    expect(result.resultText).toBe('Failed: Update "My Note"\n\nnot allowed');
  });

  test("omits args and card input for non-record args", () => {
    const result = buildConfirmedActionResult(
      { ...pending, args: "raw-string" },
      { success: true, data: { status: "done" } },
    );

    expect(result.toolResult).toEqual({
      toolName: "system_update",
      data: { status: "done" },
    });
    expect(result.cards[0]).not.toHaveProperty("input");
  });
});

describe("buildConfirmedActionResult for several uploads", () => {
  const savedUploads: PendingConfirmation = {
    id: "approval-uploads",
    toolName: "system_create",
    summary: "Save 2 uploaded files?",
    args: {
      entityType: "note",
      source: { kind: "uploads", items: [] },
      confirmed: true,
      confirmationToken: "token-2",
    },
  };

  test("remembers every saved file and shows each saved image", () => {
    const result = buildConfirmedActionResult(savedUploads, {
      success: true,
      data: {
        status: "generating",
        items: [
          {
            filename: "notes.md",
            entityType: "note",
            title: "Field Notes",
            entityId: "field-notes",
            status: "generating",
          },
          {
            filename: "harbor.png",
            entityType: "image",
            title: "harbor",
            entityId: "harbor",
            status: "generating",
            jobId: "job-harbor",
            attachment: {
              mediaType: "image/png",
              url: "/api/chat/attachments/image?id=harbor",
              filename: "harbor.png",
            },
          },
        ],
      },
    });

    expect(result.entityMemoryRefs).toEqual([
      {
        entityType: "note",
        entityId: "field-notes",
        operation: "created",
        title: "Field Notes",
        status: "generating",
      },
      {
        entityType: "image",
        entityId: "harbor",
        operation: "created",
        title: "harbor",
        status: "generating",
      },
    ]);
    expect(result.cards.map((card) => card.kind)).toEqual([
      "tool-approval",
      "attachment",
    ]);
  });
});
