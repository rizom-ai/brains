import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { CommentProposal } from "@brains/contracts";
import type { Conversation, Message } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import type { FoundComment } from "../../../src/lib/channel-pickup/comment-extractor";
import {
  entryLinkedIn,
  type CommentPickupDeps,
} from "../../../src/lib/channel-pickup/comments";
import type { ChannelBookmark } from "../../../src/lib/channel-pickup/bookmark";
import {
  channelBookmarks,
  pickUpChannel,
  type ChannelPickupDeps,
} from "../../../src/lib/channel-pickup/pickup";
import { installConversationMemory } from "../../conversation-memory-plugins";

const CONVERSATION = "discord:1466";
const LINK = "https://brain.example/studio/entities/note/lantern-night";

const conversation: Conversation = {
  id: CONVERSATION,
  sessionId: CONVERSATION,
  interfaceType: "discord",
  channelId: "1466",
  channelName: "programme",
  startedAt: "2026-12-24T13:40:00.000Z",
  lastActiveAt: "2026-12-24T13:45:00.000Z",
  createdAt: "2026-12-24T13:40:00.000Z",
  updatedAt: "2026-12-24T13:45:00.000Z",
  metadata: {},
};

function message(
  position: number,
  name: string,
  content: string,
  groupId?: string,
): Message {
  return {
    id: `m${position}`,
    conversationId: CONVERSATION,
    role: "user",
    content,
    timestamp: `2026-12-24T13:4${position}:00.000Z`,
    metadata: {
      actor: {
        identity: { kind: "user", userId: `usr_${name.toLowerCase()}` },
        interfaceType: "discord",
        role: "user",
        displayName: name,
      },
      userPermissionLevel: "trusted",
      source: { messageId: `discord-${position}` },
      spaceId: "discord:1466",
      ...(groupId ? { groupId } : {}),
    },
  };
}

const remark = {
  by: "usr_tomas",
  name: "Tomas",
  at: "2026-12-24T13:42:00.000Z",
  text: "Is eleven right? The last ferry leaves at 22:40.",
};
const raised: FoundComment = {
  quote: "The lanterns go out at eleven",
  sourcePosition: 2,
  remarks: [remark],
};

describe("proposing comments while picking up a channel", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let deps: ChannelPickupDeps;
  let said: Message[];
  let found: FoundComment[];
  let extract: ReturnType<typeof mock>;
  let proposed: CommentProposal[];
  let readInRoom: boolean[];

  const bookmark = (): Promise<ChannelBookmark | null> =>
    channelBookmarks(harness.getMockShell().getRuntimeState()).get(
      CONVERSATION,
    );

  function commenting(): ChannelPickupDeps {
    const comments: CommentPickupDeps = {
      extractor: { extract },
      about: entryLinkedIn,
      entry: async ({ entityType, id }, inItsRoom) => {
        readInRoom.push(inItsRoom);
        return {
          entityType,
          id,
          content: "The lanterns go out at eleven, before the last ferry.",
        };
      },
      propose: async (proposal) => {
        proposed.push(proposal);
        return "proposed";
      },
    };
    return { ...deps, comments };
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-comment-pickup" });
    await installConversationMemory(harness);
    said = [
      message(1, "Noor", `The programme is here: ${LINK}`),
      message(2, "Tomas", remark.text),
    ];
    found = [raised];
    proposed = [];
    readInRoom = [];
    extract = mock(async () => ({ comments: found }));
    const base: ChannelPickupDeps = {
      conversations: {
        get: async (id) => (id === CONVERSATION ? conversation : null),
        countMessages: async () => said.length,
        getMessages: async (_id, options) =>
          said.slice(
            (options?.range?.start ?? 1) - 1,
            options?.range?.end ?? said.length,
          ),
      },
      bookmarks: channelBookmarks(harness.getMockShell().getRuntimeState()),
      extractor: {
        extract: async () => ({ items: [], updates: [], withdrawals: [] }),
      },
      entityService: harness.getEntityService(),
      visibility: "shared",
      group: async () => undefined,
      members: async () => [],
      contextSize: 2,
    };
    deps = base;
  });

  it("proposes nothing unless the brain is set to", async () => {
    const result = await pickUpChannel(deps, CONVERSATION, "job-1");
    expect(result).toMatchObject({ status: "processed", through: 2 });
    expect(result).not.toHaveProperty("proposals");
    expect(extract).not.toHaveBeenCalled();
  });

  it("proposes what the channel says about the entry it links to, named after the channel", async () => {
    const result = await pickUpChannel(commenting(), CONVERSATION, "job-1");

    expect(result).toMatchObject({
      status: "processed",
      proposals: ["discord:1466:2"],
    });
    expect(proposed).toEqual([
      {
        entityType: "note",
        entityId: "lantern-night",
        quote: "The lanterns go out at eleven",
        remarks: [remark],
        conversationId: CONVERSATION,
        place: "programme",
        key: "discord:1466:2",
      },
    ]);
  });

  it("reads a linked entry only as the whole team may, and forgets nothing", async () => {
    said = [
      ...said,
      message(3, "Noor", "One more."),
      message(4, "Noor", "And another."),
    ];
    await pickUpChannel(commenting(), CONVERSATION, "job-1");
    expect(readInRoom).toEqual([false]);
    expect(await bookmark()).not.toHaveProperty("forget");
  });

  it("passes over a guest where guests can read, and the entry they link to", async () => {
    const inOpenSpace = (one: Message, fromTeam: boolean): Message => ({
      ...one,
      metadata: {
        ...one.metadata,
        userPermissionLevel: "public",
        source: { messageId: one.id, ...(fromTeam && { fromTeam }) },
      },
    });
    said = [
      inOpenSpace(message(1, "Noor", `The programme is here: ${LINK}`), true),
      inOpenSpace(message(2, "Gina", `Better: ${LINK}-by-gina`), false),
      inOpenSpace(message(3, "Tomas", remark.text), true),
    ];

    await pickUpChannel(commenting(), CONVERSATION, "job-1");

    expect(extract.mock.calls[0]?.[0]).toMatchObject({
      entry: { id: "lantern-night" },
      fresh: [
        expect.not.objectContaining({ guestWords: true }),
        { position: 2, guestWords: true },
        expect.not.objectContaining({ guestWords: true }),
      ],
    });
  });

  it("still knows the entry when the link is a few messages back", async () => {
    await pickUpChannel(commenting(), CONVERSATION, "job-1");
    proposed = [];
    said = [...said, message(3, "Noor", "And the choir starts too late.")];
    found = [{ ...raised, sourcePosition: 3 }];

    const result = await pickUpChannel(commenting(), CONVERSATION, "job-2");

    expect(result).toMatchObject({ proposals: ["discord:1466:3"] });
    expect(proposed[0]).toMatchObject({ entityId: "lantern-night" });
  });

  describe("in a room about an entry, read only for comments", () => {
    const inRoom = (one: Message): Message => ({
      ...one,
      metadata: {
        ...one.metadata,
        aboutEntry: { entityType: "note", entityId: "lantern-night" },
        commentsFor: ["usr_noor", "usr_tomas"],
      },
    });
    let items: ReturnType<typeof mock>;

    beforeEach(() => {
      said = [
        inRoom(message(1, "Noor", "Shall we look at the programme?")),
        inRoom(message(2, "Tomas", remark.text)),
      ];
      items = mock(async () => ({ items: [], updates: [], withdrawals: [] }));
      deps = { ...deps, extractor: { extract: items } };
    });

    it("proposes to the people of the room, on the room's entry", async () => {
      const result = await pickUpChannel(commenting(), CONVERSATION, "job-1");

      expect(result).toMatchObject({
        status: "processed",
        through: 2,
        created: [],
        proposals: ["discord:1466:2"],
      });
      expect(proposed[0]).toMatchObject({
        entityType: "note",
        entityId: "lantern-night",
        audience: ["usr_noor", "usr_tomas"],
      });
    });

    it("reads the room's entry as the room's own, whoever else may read it", async () => {
      await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(readInRoom).toEqual([true]);
    });

    it("lists what was said to be forgotten once it is no longer needed to read what follows", async () => {
      said = [
        ...said,
        inRoom(message(3, "Noor", "And the choir starts too late.")),
        inRoom(message(4, "Tomas", "Half past eight then.")),
      ];
      await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(await bookmark()).toEqual({
        processedThrough: 4,
        forget: ["discord-1", "discord-2"],
      });
    });

    it("still lists it once the room is kept and read for more than comments", async () => {
      await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(await bookmark()).toEqual({ processedThrough: 2 });
      const kept = (position: number, content: string): Message => {
        const one = message(position, "Noor", content);
        return { ...one, metadata: { ...one.metadata, keptRoom: true } };
      };
      said = [
        ...said,
        kept(3, "We agreed on blue."),
        kept(4, "And on two lanterns."),
      ];

      await pickUpChannel(commenting(), CONVERSATION, "job-2");

      expect(await bookmark()).toMatchObject({
        processedThrough: 4,
        forget: ["discord-1", "discord-2"],
      });
    });

    it("keeps what is still to be forgotten when a later batch is read for more", async () => {
      await channelBookmarks(harness.getMockShell().getRuntimeState()).set(
        CONVERSATION,
        { processedThrough: 2, forget: ["discord-0"] },
      );
      const one = message(3, "Noor", "We agreed on blue.");
      said = [
        ...said,
        { ...one, metadata: { ...one.metadata, keptRoom: true } },
      ];

      await pickUpChannel(commenting(), CONVERSATION, "job-2");

      expect((await bookmark())?.forget).toContain("discord-0");
    });

    it("records nothing else of what is said there", async () => {
      await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(items).not.toHaveBeenCalled();
      expect(
        await channelBookmarks(harness.getMockShell().getRuntimeState()).get(
          CONVERSATION,
        ),
      ).toEqual({ processedThrough: 2 });
    });

    it("proposes only to those who were there for all of it", async () => {
      const [first, second] = said;
      if (!first || !second) throw new Error("No messages");
      said = [
        first,
        {
          ...second,
          metadata: { ...second.metadata, commentsFor: ["usr_tomas"] },
        },
      ];
      await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(proposed[0]).toMatchObject({ audience: ["usr_tomas"] });
    });

    it("passes over it when the brain is no longer set to propose", async () => {
      const result = await pickUpChannel(deps, CONVERSATION, "job-1");
      expect(result).toMatchObject({ status: "processed", through: 2 });
      expect(items).not.toHaveBeenCalled();
      expect(extract).not.toHaveBeenCalled();
    });

    it("is apart from what the room says once the brain keeps it", async () => {
      said = [
        ...said,
        {
          ...message(3, "Noor", "We agreed on blue."),
          metadata: { ...message(3, "Noor", "").metadata, keptRoom: true },
        },
      ];
      const result = await pickUpChannel(commenting(), CONVERSATION, "job-1");
      expect(result).toMatchObject({ status: "processed", through: 3 });
      expect(items).toHaveBeenCalledTimes(1);
      expect(items.mock.calls[0]?.[0]).toMatchObject({
        fresh: [{ position: 3 }],
        context: [],
      });
    });
  });

  it("keeps what a group said with the people of that group", async () => {
    said = said.map((one, index) =>
      message(
        index + 1,
        index === 0 ? "Noor" : "Tomas",
        one.content,
        "grp_programme",
      ),
    );
    const grouped: ChannelPickupDeps = {
      ...commenting(),
      group: async () => ({
        userIds: new Set(["usr_noor", "usr_tomas"]),
        share: async () => undefined,
      }),
    };

    await pickUpChannel(grouped, CONVERSATION, "job-1");

    expect(proposed[0]).toMatchObject({
      audience: ["usr_noor", "usr_tomas"],
      key: "discord-1466-group:2",
    });
  });

  it("proposes nothing to a group with nobody left in it", async () => {
    said = said.map((one, index) =>
      message(
        index + 1,
        index === 0 ? "Noor" : "Tomas",
        one.content,
        "grp_programme",
      ),
    );

    const result = await pickUpChannel(
      {
        ...commenting(),
        group: async () => ({
          userIds: new Set(),
          share: async (): Promise<undefined> => undefined,
        }),
      },
      CONVERSATION,
      "job-1",
    );

    expect(proposed).toEqual([]);
    expect(result).toMatchObject({
      status: "processed",
      through: 2,
      proposals: [],
    });
    expect(extract).not.toHaveBeenCalled();
  });
});
