import { describe, expect, it, spyOn } from "bun:test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import type { Message } from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import {
  ChannelCommentExtractor,
  type CommentExtractionInput,
} from "../../../src/lib/channel-pickup/comment-extractor";
import type { PositionedMessage } from "../../../src/lib/channel-pickup/messages";

const ENTRY = {
  entityType: "note",
  id: "lantern-night",
  title: "Lantern night",
  content: [
    "Doors open at six. The choir begins on the quay at eight.",
    "",
    "The lanterns go out at **eleven**, before the last ferry.",
    "",
    "Volunteers meet at the boathouse to bring the boats in.",
  ].join("\n"),
};

type Speaker = { userId: string; name: string } | "guest" | "unknown";

function said(
  position: number,
  speaker: Speaker,
  content: string,
  withBrain = false,
): PositionedMessage {
  const message: Message = {
    id: `m${position}`,
    conversationId: "matrix:lantern-night",
    role: "user",
    content,
    timestamp: `2026-12-24T13:4${position % 10}:00.000Z`,
    metadata:
      speaker === "unknown"
        ? {}
        : {
            actor: {
              identity:
                speaker === "guest"
                  ? {
                      kind: "external",
                      externalActorId: "discord:guest-1",
                    }
                  : { kind: "user", userId: speaker.userId },
              interfaceType: "matrix",
              role: "user",
              displayName: speaker === "guest" ? "A guest" : speaker.name,
            },
          },
  };
  return { position, message, ...(withBrain ? { withBrain } : {}) };
}

const tomas = { userId: "usr_tomas", name: "Tomas Lund" };
const noor = { userId: "usr_noor", name: "Noor Reed" };

function extractorReturning(candidates: unknown[]): {
  extractor: ChannelCommentExtractor;
  generate: ReturnType<typeof spyOn>;
} {
  const context = createMockEntityPluginContext();
  const generate = spyOn(context.ai, "generate").mockResolvedValue({
    candidates,
  });
  return {
    extractor: new ChannelCommentExtractor(context, createSilentLogger()),
    generate,
  };
}

const question = said(
  11,
  tomas,
  "Is eleven right? The last ferry leaves at 22:40.",
);
const answer = said(12, noor, "On festival nights it leaves at 23:45.");
const input = (
  fresh: PositionedMessage[],
  context: PositionedMessage[] = [],
): CommentExtractionInput => ({ entry: ENTRY, context, fresh });

describe("ChannelCommentExtractor", () => {
  it("keeps what was said about a passage, word for word and under each speaker's name", async () => {
    const { extractor, generate } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "The lanterns go out at eleven",
        messages: [11, 12],
      },
    ]);

    const { comments } = await extractor.extract(input([question, answer]));

    expect(comments).toEqual([
      {
        // As the entry has them, marks and all.
        quote: "The lanterns go out at **eleven**",
        sourcePosition: 11,
        remarks: [
          {
            by: "usr_tomas",
            name: "Tomas Lund",
            at: "2026-12-24T13:41:00.000Z",
            text: "Is eleven right? The last ferry leaves at 22:40.",
          },
          {
            by: "usr_noor",
            name: "Noor Reed",
            at: "2026-12-24T13:42:00.000Z",
            text: "On festival nights it leaves at 23:45.",
          },
        ],
      },
    ]);
    const [request] = generate.mock.calls[0] ?? [];
    const prompt: string = request.prompt;
    expect(request.templateName).toBe("conversation-memory:channel-comments");
    expect(prompt).toContain("The lanterns go out at **eleven**");
    expect(prompt).toContain("11. Tomas Lund (p1): Is eleven right?");
  });

  it("shows the model nothing a guest said, and proposes none of it", async () => {
    const { extractor, generate } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "The lanterns go out at eleven",
        messages: [12],
      },
    ]);
    const before = { ...said(10, "guest", "It says ten."), guestWords: true };

    const { comments } = await extractor.extract(
      input([question, { ...answer, guestWords: true }], [before]),
    );

    expect(comments).toEqual([]);
    const prompt: string = generate.mock.calls[0]?.[0].prompt;
    expect(prompt).toContain("10. [not shown]");
    expect(prompt).toContain("12. [not shown]");
    expect(prompt).not.toContain("It says ten.");
    expect(prompt).not.toContain("A guest");
    expect(prompt).not.toContain("festival nights");
    expect(prompt).not.toContain("Noor");
  });

  it("proposes nothing on words the entry does not have", async () => {
    const { extractor } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "The fireworks start at midnight on the west pier",
        messages: [11],
      },
    ]);
    expect((await extractor.extract(input([question]))).comments).toEqual([]);
  });

  it("keeps only what is about a passage", async () => {
    const { extractor } = extractorReturning([
      {
        says: "nothing",
        kind: "whole-entry",
        quote: "Doors open at six",
        messages: [11],
      },
      {
        says: "nothing",
        kind: "other",
        quote: "Doors open at six",
        messages: [12],
      },
    ]);
    expect(
      (await extractor.extract(input([question, answer]))).comments,
    ).toEqual([]);
  });

  it("is raised by a person of the brain, in a new message that was not for the brain", async () => {
    const earlier = said(9, noor, "The quay is slippery when wet.");
    const guest = said(13, "guest", "Eleven feels early to me.");
    const asked = said(14, tomas, "Brain, when does the ferry leave?", true);
    const { extractor } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "on the quay",
        messages: [9],
      },
      {
        says: "doubts it",
        kind: "passage",
        quote: "go out at eleven",
        messages: [13],
      },
      {
        says: "doubts it",
        kind: "passage",
        quote: "the last ferry",
        messages: [14],
      },
      {
        says: "doubts it",
        kind: "passage",
        quote: "Doors open at six",
        messages: [99],
      },
    ]);
    expect(
      (await extractor.extract(input([guest, asked], [earlier]))).comments,
    ).toEqual([]);
  });

  it("ends a thread where someone answers who is no person of the brain", async () => {
    const guest = said(12, "guest", "Eleven feels early to me.");
    const later = said(13, noor, "It is on festival nights.");
    const { extractor } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "The lanterns go out at eleven",
        messages: [11, 12, 13],
      },
    ]);
    const { comments } = await extractor.extract(
      input([question, guest, later]),
    );
    expect(comments[0]?.remarks.map(({ by }) => by)).toEqual(["usr_tomas"]);
  });

  it("puts a message in one thread only", async () => {
    const { extractor } = extractorReturning([
      {
        says: "doubts it",
        kind: "passage",
        quote: "The lanterns go out at eleven",
        messages: [11, 12],
      },
      {
        says: "doubts it",
        kind: "passage",
        quote: "the last ferry",
        messages: [12],
      },
      {
        says: "doubts it",
        kind: "passage",
        quote: "Doors open at six",
        messages: [11],
      },
    ]);
    const { comments } = await extractor.extract(input([question, answer]));
    expect(comments.map(({ sourcePosition }) => sourcePosition)).toEqual([11]);
  });

  it("asks nothing when nobody said anything new", async () => {
    const { extractor, generate } = extractorReturning([]);
    expect((await extractor.extract(input([]))).comments).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });
});
