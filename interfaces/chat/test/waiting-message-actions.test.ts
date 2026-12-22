import { describe, expect, it } from "bun:test";
import {
  createWaitingMessageActions,
  type WaitingMessageAdapter,
} from "../src/waiting-message-actions";
import {
  LEFT_OUT_NOTICE,
  type WaitingMessageActions,
} from "../src/waiting-messages";

const discordMessage = {
  owner: "one",
  threadId: "discord:guild:channel:thread",
  messageId: "message",
  excerpt: "Hello bot",
};
const slackMessage = { ...discordMessage, threadId: "slack:C1:17.01" };
const matrixMessage = { ...discordMessage, threadId: "matrix:!room" };

function setUp(
  options: {
    memberCounts?: number[];
    discordStatus?: number;
    reactionId?: string;
  } = {},
): { actions: WaitingMessageActions; calls: unknown[]; waits: number[] } {
  const calls: unknown[] = [];
  const waits: number[] = [];
  const memberCounts = [...(options.memberCounts ?? [2])];
  const adapter: WaitingMessageAdapter = {
    addReaction: async (...args): Promise<unknown> => {
      calls.push(["add", ...args]);
      return options.reactionId;
    },
    deleteMessage: async (...args): Promise<void> => {
      calls.push(["delete", ...args]);
    },
    removeReaction: async (...args): Promise<void> => {
      calls.push(["remove", ...args]);
    },
    channelIdFromThreadId: (threadId) => threadId,
    fetchChannelInfo: async (id) => {
      const memberCount = memberCounts.shift();
      if (!memberCount) throw new Error("Room not available");
      return { id, memberCount, metadata: {} };
    },
  };
  const actions = createWaitingMessageActions({
    adapter: () => adapter,
    thread: (threadId) => ({
      post: async (message): Promise<void> => {
        calls.push(["post", threadId, message]);
      },
    }),
    discordBotToken: "token",
    fetchFn: async (url, init) => {
      calls.push(["fetch", String(url), JSON.parse(String(init?.body))]);
      return new Response("{}", { status: options.discordStatus ?? 200 });
    },
    wait: async (ms) => {
      waits.push(ms);
    },
  });
  return { actions, calls, waits };
}

describe("waiting message actions", () => {
  it("reacts with the hourglass in each platform's form", async () => {
    const { actions, calls } = setUp();
    await actions.addReaction(discordMessage);
    await actions.addReaction(slackMessage);
    await actions.addReaction(matrixMessage);
    await actions.removeReaction(slackMessage);
    expect(calls).toEqual([
      ["add", discordMessage.threadId, "message", "⏳"],
      ["add", slackMessage.threadId, "message", "hourglass_flowing_sand"],
      ["add", matrixMessage.threadId, "message", "⏳"],
      ["remove", slackMessage.threadId, "message", "hourglass_flowing_sand"],
    ]);
  });

  it("takes back a Matrix reaction by its own id, as after a restart", async () => {
    const { actions, calls } = setUp({ reactionId: "$reaction" });
    expect(await actions.addReaction(matrixMessage)).toBe("$reaction");
    calls.length = 0;
    await actions.removeReaction({ ...matrixMessage, reactionId: "$reaction" });
    expect(calls).toEqual([["delete", matrixMessage.threadId, "$reaction"]]);
  });

  it("replies to the message itself on Discord", async () => {
    const { actions, calls } = setUp();
    await actions.reply(discordMessage);
    expect(calls).toEqual([
      [
        "fetch",
        "https://discord.com/api/v10/channels/thread/messages",
        {
          content: LEFT_OUT_NOTICE,
          message_reference: { message_id: "message" },
        },
      ],
    ]);
  });

  it("fails when Discord refuses the reply, as for a deleted message", async () => {
    const { actions } = setUp({ discordStatus: 400 });
    await expect(actions.reply(discordMessage)).rejects.toThrow("400");
  });

  it("quotes the message in its thread on Slack and Matrix", async () => {
    const { actions, calls } = setUp();
    await actions.reply(slackMessage);
    await actions.reply(matrixMessage);
    const markdown = `> Hello bot\n\n${LEFT_OUT_NOTICE}`;
    expect(calls).toEqual([
      ["post", slackMessage.threadId, { markdown }],
      ["post", matrixMessage.threadId, { markdown }],
    ]);
  });

  it("posts into a Matrix room only once the bot knows it", async () => {
    const { actions, calls, waits } = setUp({ memberCounts: [0, 0, 2] });
    await actions.reply(matrixMessage);
    expect(waits).toEqual([1_000, 2_000]);
    expect(calls).toHaveLength(1);

    const never = setUp({ memberCounts: [] });
    await expect(never.actions.reply(matrixMessage)).rejects.toThrow(
      "not synced",
    );
    expect(never.calls).toEqual([]);
  });
});
