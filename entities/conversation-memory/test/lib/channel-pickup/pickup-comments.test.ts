import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { CommentProposal } from "@brains/contracts";
import type { Conversation, Message } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import type { FoundComment } from "../../../src/lib/channel-pickup/comment-extractor";
import {
  entryLinkedIn,
  type CommentPickupDeps,
} from "../../../src/lib/channel-pickup/comments";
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

  function commenting(): ChannelPickupDeps {
    const comments: CommentPickupDeps = {
      extractor: { extract },
      about: entryLinkedIn,
      entry: async ({ entityType, id }) => ({
        entityType,
        id,
        content: "The lanterns go out at eleven, before the last ferry.",
      }),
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

  it("still knows the entry when the link is a few messages back", async () => {
    await pickUpChannel(commenting(), CONVERSATION, "job-1");
    proposed = [];
    said = [...said, message(3, "Noor", "And the choir starts too late.")];
    found = [{ ...raised, sourcePosition: 3 }];

    const result = await pickUpChannel(commenting(), CONVERSATION, "job-2");

    expect(result).toMatchObject({ proposals: ["discord:1466:3"] });
    expect(proposed[0]).toMatchObject({ entityId: "lantern-night" });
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
});
