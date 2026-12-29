import { describe, expect, it } from "bun:test";
import type { ModelMessage } from "ai";
import {
  firstStepReminder,
  followUpReminder,
  isOwnReminder,
  searchGuidance,
  type ReminderContext,
} from "../src/local-answer-reminders";

const member: ReminderContext = {
  memberSearch: true,
  publicPeerSearch: false,
  incomingPeer: false,
};
const publicPeer: ReminderContext = {
  memberSearch: false,
  publicPeerSearch: true,
  incomingPeer: true,
};
const ordinary: ReminderContext = {
  memberSearch: false,
  publicPeerSearch: false,
  incomingPeer: false,
};

const user = (content: string): ModelMessage => ({ role: "user", content });

const searchResult = (
  content: string,
): { toolName: string; output: unknown } => ({
  toolName: "system_search",
  output: {
    success: true,
    data: {
      results: [
        { entity: { id: "n1", entityType: "note", content, metadata: {} } },
      ],
    },
  },
});

const peerResult = (state: string): { toolName: string; output: unknown } => ({
  toolName: "agent_call",
  output: {
    success: true,
    data: { state, response: "Words from a peer", sources: [] },
  },
});

describe("local answer reminders", () => {
  it("checks a supplied passage or a public lookup before any tool call", () => {
    const passage = user("Coffee is $3. Tea comes in a pot. Price of tea?");
    expect(firstStepReminder(passage, member)?.content).toContain(
      "supplied text",
    );
    // A short lookup is not a passage, and a non-member gets no passage check.
    expect(firstStepReminder(user("Price of tea?"), member)).toBeUndefined();
    expect(firstStepReminder(passage, ordinary)).toBeUndefined();
    expect(
      firstStepReminder(user("What does this site offer?"), publicPeer)
        ?.content,
    ).toContain("system_search");
    expect(
      firstStepReminder({ role: "assistant", content: "Hi" }, publicPeer),
    ).toBeUndefined();
    expect(firstStepReminder(undefined, member)).toBeUndefined();
  });

  it("checks a completed peer answer, in the public variant for a public lookup", () => {
    const own = followUpReminder([], [peerResult("completed")], member);
    expect(own?.content).toContain("Copy links exactly");
    expect(
      followUpReminder([], [peerResult("completed")], publicPeer)?.content,
    ).toContain("Cite each relevant sourceUrl once");
    expect(
      followUpReminder([], [peerResult("working")], ordinary),
    ).toBeUndefined();
    // A peer reading this brain's records counts as peer evidence.
    expect(
      followUpReminder([], [searchResult("Notes")], publicPeer)?.content,
    ).toContain("Cite each relevant sourceUrl once");
  });

  it("checks a member's note evidence for the question just asked", () => {
    const note =
      "The pool opens at 7. Swimming starts by the lockers. Entry costs $4.";
    const asked: ModelMessage[] = [
      user("Where and when does swimming start?"),
      { role: "assistant", content: "Searching" },
      { role: "tool", content: [] },
    ];
    const reminder = followUpReminder(asked, [searchResult(note)], member);
    expect(reminder?.role).toBe("system");
    expect(reminder?.content).not.toContain(note);
    // Without a question before the tool results, only the record check applies.
    expect(
      followUpReminder(
        [{ role: "tool", content: [] }],
        [searchResult(note)],
        member,
      )?.content,
    ).toContain("Give only the requested facts");
    expect(
      followUpReminder(asked, [searchResult(note)], ordinary),
    ).toBeUndefined();
  });

  it("recognizes only its own reminder messages", () => {
    const reminder = firstStepReminder(
      user("What does this site offer?"),
      publicPeer,
    );
    expect(reminder && isOwnReminder(reminder)).toBe(true);
    expect(isOwnReminder({ role: "system", content: "Read-only" })).toBe(false);
    expect(isOwnReminder(user("Hi"))).toBe(false);
  });

  it("guides personal, public peer and public searches differently", () => {
    const personal = searchGuidance({ personal: true, publicPeer: false });
    const peer = searchGuidance({ personal: false, publicPeer: true });
    const visitor = searchGuidance({ personal: false, publicPeer: false });
    expect(new Set([personal, peer, visitor]).size).toBe(3);
    expect(personal).toContain("search the user's notes");
    expect(peer).toContain("read-only conversation");
  });
});
