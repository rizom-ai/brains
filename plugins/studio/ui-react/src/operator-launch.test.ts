import { describe, expect, it } from "bun:test";
import {
  createStudioChatHandoffState,
  createStudioChatQuestionState,
  readStudioChatHandoffState,
  readStudioChatQuestionState,
} from "../../src/chat-handoff-contract";

describe("semantic operator launches", () => {
  it("carries a question into Studio Chat, and nothing that is not one", () => {
    expect(
      readStudioChatQuestionState(
        createStudioChatQuestionState(" company field "),
      ),
    ).toBe("company field");
    expect(
      readStudioChatQuestionState(createStudioChatQuestionState("  ")),
    ).toBeNull();
    expect(
      readStudioChatQuestionState({
        studioChatQuestion: { version: 2, question: "x" },
      }),
    ).toBeNull();
    expect(
      readStudioChatQuestionState(
        createStudioChatHandoffState("mail-items", "mail-1", "x"),
      ),
    ).toBeNull();
    expect(readStudioChatQuestionState(null)).toBeNull();
  });

  it("creates and bounds native Studio Chat handoff state", () => {
    const state = createStudioChatHandoffState(
      "mail-items",
      "mail-1",
      "Time-sensitive request",
    );

    expect(readStudioChatHandoffState(state)).toEqual({
      sourceId: "mail-items",
      itemId: "mail-1",
      label: "Time-sensitive request",
      prompt: "Help me understand this Inbox item and decide what to do next.",
    });
    expect(
      readStudioChatHandoffState({
        studioChatHandoff: {
          ...state.studioChatHandoff,
          sourceId: "../../private",
        },
      }),
    ).toBeNull();
  });
});
