import { describe, expect, it } from "bun:test";
import {
  answered,
  asked,
  decided,
  failed,
  newConversation,
  sourceOpening,
  undecided,
  type AskTurn,
} from "../src/obsidian/ask-model";

const turn = (overrides: Partial<AskTurn> = {}): AskTurn => ({
  conversation: "ask-1",
  text: "You steep it.",
  sources: [],
  confirmations: [],
  ...overrides,
});

/**
 * The Ask panel's conversation: what was asked, what the brain said, and
 * the changes that wait for a yes or a no.
 */
describe("a conversation with the brain", () => {
  it("starts empty, in no conversation yet", () => {
    expect(newConversation()).toEqual({
      conversation: undefined,
      waiting: false,
      entries: [],
    });
  });

  it("shows the question at once and waits for the brain", () => {
    const model = asked(newConversation(), "What about tea?");

    expect(model.waiting).toBe(true);
    expect(model.entries).toEqual([{ by: "you", text: "What about tea?" }]);
  });

  it("takes the brain's answer and the conversation it was in", () => {
    const model = answered(
      asked(newConversation(), "What about tea?"),
      turn({
        sources: [{ title: "Tea", path: "tea.md" }],
        confirmations: [{ id: "a1", summary: "Create a link?" }],
      }),
    );

    expect(model.waiting).toBe(false);
    expect(model.conversation).toBe("ask-1");
    expect(model.entries[1]).toEqual({
      by: "brain",
      text: "You steep it.",
      sources: [{ title: "Tea", path: "tea.md" }],
      confirmations: [
        { id: "a1", summary: "Create a link?", state: "waiting" },
      ],
    });
  });

  it("shows a turn that failed as the brain's error", () => {
    const model = answered(
      asked(newConversation(), "Hello?"),
      turn({ text: "", error: "The model did not answer." }),
    );

    expect(model.entries[1]).toMatchObject({
      by: "brain",
      text: "",
      error: "The model did not answer.",
    });
  });

  it("says why when the brain could not be asked, and stops waiting", () => {
    const model = failed(
      asked(newConversation(), "Hello?"),
      "Your brain cannot be reached.",
    );

    expect(model.waiting).toBe(false);
    expect(model.entries[1]).toEqual({
      by: "plugin",
      text: "Your brain cannot be reached.",
    });
    // The conversation is still the one it was.
    expect(model.conversation).toBeUndefined();
  });

  it("marks a change as approved or declined, and waits for what follows", () => {
    const waitingOn = answered(
      asked(newConversation(), "Save it"),
      turn({
        confirmations: [
          { id: "a1", summary: "Create a link?" },
          { id: "a2", summary: "Publish it?" },
        ],
      }),
    );

    const model = decided(waitingOn, "a1", true);

    expect(model.waiting).toBe(true);
    const [, brain] = model.entries;
    expect(brain?.by === "brain" && brain.confirmations).toEqual([
      { id: "a1", summary: "Create a link?", state: "approved" },
      { id: "a2", summary: "Publish it?", state: "waiting" },
    ]);
    expect(decided(model, "a1", false).entries).toEqual(model.entries);
    expect(decided(waitingOn, "a2", false).entries[1]).toMatchObject({
      confirmations: [
        { id: "a1", state: "waiting" },
        { id: "a2", state: "declined" },
      ],
    });
  });

  it("lets a yes or no be given again when the brain did not hear it", () => {
    const waitingOn = answered(
      asked(newConversation(), "Save it"),
      turn({ confirmations: [{ id: "a1", summary: "Create a link?" }] }),
    );

    const model = failed(
      undecided(decided(waitingOn, "a1", true), "a1"),
      "Your brain cannot be reached.",
    );

    expect(model.waiting).toBe(false);
    expect(model.entries[1]).toMatchObject({
      confirmations: [{ id: "a1", state: "waiting" }],
    });
    expect(model.entries.at(-1)).toEqual({
      by: "plugin",
      text: "Your brain cannot be reached.",
    });
  });

  it("leaves the model it was given as it was", () => {
    const before = asked(newConversation(), "One");
    const snapshot = JSON.stringify(before);

    answered(before, turn());
    failed(before, "x");

    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe("a source in the panel", () => {
  const holds = (path: string): boolean => path === "tea.md";

  it("opens the file the vault holds", () => {
    expect(sourceOpening({ title: "Tea", path: "tea.md" }, holds)).toEqual({
      kind: "file",
      path: "tea.md",
    });
  });

  it("opens another brain's entry by its address, before its page", () => {
    expect(
      sourceOpening(
        {
          title: "Tea Ceremonies",
          url: "https://yeehaa.io/essays/tea",
          address: "@yeehaa.io/post/tea",
        },
        holds,
      ),
    ).toEqual({ kind: "other-brain", address: "@yeehaa.io/post/tea" });
  });

  it("opens a page by a safe link, and is only named otherwise", () => {
    expect(
      sourceOpening({ title: "Web", url: "https://example.com/tea" }, holds),
    ).toEqual({ kind: "page", url: "https://example.com/tea" });
    expect(
      sourceOpening({ title: "Odd", url: "javascript:alert(1)" }, holds),
    ).toEqual({ kind: "named" });
    expect(sourceOpening({ title: "Gone", path: "gone.md" }, holds)).toEqual({
      kind: "named",
    });
  });
});
