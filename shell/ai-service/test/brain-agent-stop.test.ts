import { describe, expect, it } from "bun:test";

import { shouldStopToolLoop } from "../src/brain-agent";

describe("BrainAgent stop conditions", () => {
  it("stops the tool loop after a tool requests confirmation", () => {
    const shouldStop = shouldStopToolLoop({
      steps: [
        {
          toolResults: [
            {
              toolCallId: "call-1",
              toolName: "system_update",
              output: {
                needsConfirmation: true,
                toolName: "system_update",
                summary: 'Update "Untitled"?',
                args: { entityType: "note", id: "untitled" },
              },
            },
          ],
        },
      ],
    });

    expect(shouldStop).toBe(true);
  });

  it.each([
    { prompt: undefined, stop: false },
    { prompt: "Which article should we use?", stop: true },
  ])("only stops for a scripted opening: $prompt", ({ prompt, stop }) => {
    const tool = { toolName: "playbook_manage", toolCallId: "start" };
    const currentState = {
      instructions: ["Ask for the article if missing."],
      ...(prompt ? { prompt } : {}),
    };
    expect(
      shouldStopToolLoop({
        steps: [
          {
            toolCalls: [
              { ...tool, input: { action: "start", playbookId: "talk" } },
            ],
            toolResults: [
              { ...tool, output: { success: true, data: { currentState } } },
            ],
          },
        ],
      }),
    ).toBe(stop);
  });

  it("keeps talking when a start finds an already completed review", () => {
    const tool = { toolName: "playbook_manage", toolCallId: "review" };
    const data = {
      completedReview: { id: "prior", status: "completed" },
      guidance: "Answer the follow-up or repeat this review on request.",
    };
    expect(
      shouldStopToolLoop({
        steps: [
          {
            toolCalls: [{ ...tool, input: { action: "start" } }],
            toolResults: [{ ...tool, output: { success: true, data } }],
          },
        ],
      }),
    ).toBe(false);
  });

  it.each([
    { code: "invalid_input", stop: false },
    { code: "permission_denied", stop: true },
    { code: "handler_failed", stop: true },
  ])(
    "only lets a repeat correct a rejected reference: $code",
    ({ code, stop }) => {
      const tool = { toolName: "playbook_manage", toolCallId: "repeat" };
      expect(
        shouldStopToolLoop({
          steps: [
            {
              toolCalls: [
                {
                  ...tool,
                  input: {
                    action: "start",
                    playbookId: "board-review",
                    repeatAfter: "mistyped",
                  },
                },
              ],
              toolResults: [
                {
                  ...tool,
                  output: { success: false, code, error: "Rejected" },
                },
              ],
            },
          ],
        }),
      ).toBe(stop);
    },
  );

  it("stops the tool loop after playbook_manage starts a playbook", () => {
    const shouldStop = shouldStopToolLoop({
      steps: [
        {
          toolCalls: [
            {
              toolCallId: "call-1",
              toolName: "playbook_manage",
              input: { action: "start", playbookId: "rover-onboarding" },
            },
          ],
          toolResults: [
            {
              toolCallId: "call-1",
              toolName: "playbook_manage",
              output: {
                success: true,
                data: {
                  activeRun: { id: "run-1", currentState: "welcome" },
                  cards: [
                    {
                      kind: "actions",
                      id: "actions:playbook:run-1",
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
      ],
    });

    expect(shouldStop).toBe(true);
  });

  it("does not stop for ordinary successful tool results", () => {
    const shouldStop = shouldStopToolLoop({
      steps: [
        {
          toolResults: [
            {
              toolCallId: "call-1",
              toolName: "system_create",
              output: { success: true, data: { entityId: "note-1" } },
            },
          ],
        },
      ],
    });

    expect(shouldStop).toBe(false);
  });
});
