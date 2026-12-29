import { describe, expect, it, mock } from "bun:test";
import type { CommentProposal } from "@brains/contracts";
import type { Message } from "@brains/plugins";
import {
  entryLinkedIn,
  proposeComments,
  type CommentPickupDeps,
} from "../../../src/lib/channel-pickup/comments";
import type { PositionedMessage } from "../../../src/lib/channel-pickup/messages";

function said(
  position: number,
  content: string,
  withBrain = false,
): PositionedMessage {
  const message: Message = {
    id: `m${position}`,
    conversationId: "discord:1466",
    role: "user",
    content,
    timestamp: `2026-12-24T13:4${position % 10}:00.000Z`,
    metadata: {},
  };
  return { position, message, ...(withBrain ? { withBrain } : {}) };
}

const LINK = "https://brain.example/studio/entities/note/lantern-night";
const ENTRY = {
  entityType: "note",
  id: "lantern-night",
  content: "The lanterns go out at eleven, before the last ferry.",
};
const remark = {
  by: "usr_tomas",
  name: "Tomas Lund",
  at: "2026-12-24T13:41:00.000Z",
  text: "Is eleven right?",
};

function pickup(
  more: Partial<CommentPickupDeps> = {},
): CommentPickupDeps & { proposed: CommentProposal[] } {
  const proposed: CommentProposal[] = [];
  const deps: CommentPickupDeps = {
    extractor: {
      extract: mock(async () => ({
        comments: [
          {
            quote: "The lanterns go out at eleven",
            sourcePosition: 11,
            remarks: [remark],
          },
        ],
      })),
    },
    about: entryLinkedIn,
    entry: async () => ENTRY,
    propose: async (proposal) => {
      proposed.push(proposal);
      return "proposed";
    },
  };
  return { ...deps, ...more, proposed };
}

const batch = {
  conversationId: "discord:1466",
  key: "discord:1466",
  place: "#programme",
  context: [said(10, `Have a look at ${LINK}`)],
  fresh: [said(11, "Is eleven right?")],
};

describe("proposing comments from a conversation", () => {
  it("proposes what was said about the entry the conversation links to", async () => {
    const deps = pickup();
    expect(await proposeComments(deps, batch)).toEqual(["discord:1466:11"]);
    expect(deps.proposed).toEqual([
      {
        entityType: "note",
        entityId: "lantern-night",
        quote: "The lanterns go out at eleven",
        remarks: [remark],
        conversationId: "discord:1466",
        place: "#programme",
        key: "discord:1466:11",
      },
    ]);
  });

  it("keeps a group's talk with the group", async () => {
    const deps = pickup();
    await proposeComments(deps, {
      ...batch,
      key: "discord:1466-group",
      audience: ["usr_tomas", "usr_noor"],
    });
    expect(deps.proposed[0]).toMatchObject({
      audience: ["usr_tomas", "usr_noor"],
      key: "discord:1466-group:11",
    });
  });

  it("asks the model nothing when the conversation is about no entry", async () => {
    const deps = pickup();
    expect(
      await proposeComments(deps, { ...batch, context: [said(10, "Hello")] }),
    ).toEqual([]);
    expect(deps.extractor.extract).not.toHaveBeenCalled();
  });

  it("asks the model nothing about an entry its people may not read", async () => {
    const deps = pickup({ entry: async () => undefined });
    expect(await proposeComments(deps, batch)).toEqual([]);
    expect(deps.extractor.extract).not.toHaveBeenCalled();
  });

  it("counts only what now waits for a person", async () => {
    const duplicate = pickup({ propose: async () => "duplicate" });
    expect(await proposeComments(duplicate, batch)).toEqual([]);
    const none = pickup({ propose: async () => undefined });
    expect(await proposeComments(none, batch)).toEqual([]);
  });
});

describe("the entry a conversation links to", () => {
  it("is the one people linked to last, by its address in Studio", () => {
    expect(
      entryLinkedIn([
        said(1, "See https://brain.example/studio/entities/note/old-plan."),
        said(2, `and (${LINK}), which is newer`),
      ]),
    ).toEqual({ entityType: "note", id: "lantern-night" });
  });

  it("reads an address as it is written, encoded parts too", () => {
    expect(
      entryLinkedIn([
        said(1, "https://b.example/entities/series/Harbor%20nights?tab=1"),
      ]),
    ).toEqual({ entityType: "series", id: "Harbor nights" });
  });

  it("is none without a link, or with one only in a request to the brain", () => {
    expect(entryLinkedIn([said(1, "Is eleven right?")])).toBeUndefined();
    expect(entryLinkedIn([said(1, `Summarize ${LINK}`, true)])).toBeUndefined();
    expect(
      entryLinkedIn([said(1, "https://b.example/studio/entities/note")]),
    ).toBeUndefined();
  });
});
