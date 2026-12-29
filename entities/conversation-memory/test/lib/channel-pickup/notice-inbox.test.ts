import { describe, expect, it } from "bun:test";
import type { SpaceNoticeRequest } from "@brains/contracts";
import type { Conversation } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import {
  postPendingNotices,
  type ChannelNoticeDeps,
} from "../../../src/lib/channel-pickup/notice";
import { channelNoticeInboxSource } from "../../../src/lib/channel-pickup/notice-inbox";
import type { ChannelNotice } from "../../../src/lib/channel-pickup/bookmark";
import { channelBookmarks } from "../../../src/lib/channel-pickup/pickup";

const ROOM = "discord-discord:guild-1:1466";
const NOW = new Date("2026-11-28T14:03:00.000Z");
const admin = { permissionLevel: "admin" as const };

const room: Conversation = {
  id: ROOM,
  sessionId: ROOM,
  interfaceType: "discord",
  channelId: "discord:guild-1:1466",
  channelName: "product",
  startedAt: "2026-11-28T09:00:00.000Z",
  lastActiveAt: "2026-11-28T09:00:00.000Z",
  createdAt: "2026-11-28T09:00:00.000Z",
  updatedAt: "2026-11-28T09:00:00.000Z",
  metadata: {},
};

const pending: ChannelNotice = {
  key: "40-45",
  cards: [
    { id: "d-1", kind: "decision", title: "Keep the company field" },
    { id: "i-1", kind: "insight", title: "The mail server dropped sign-ups" },
  ],
};

/** A channel whose chat app answers each post with the next of `answers`. */
function channel(...answers: Array<string | undefined>): ChannelNoticeDeps & {
  posted: SpaceNoticeRequest[];
} {
  const posted: SpaceNoticeRequest[] = [];
  return {
    posted,
    cardExists: async () => true,
    conversations: {
      get: async (id) => (id === ROOM ? room : null),
      list: async () => [room],
    },
    bookmarks: channelBookmarks(createMockShell().getRuntimeState()),
    post: async (request): Promise<string | undefined> => {
      posted.push(request);
      return answers[posted.length - 1];
    },
    now: () => NOW,
  };
}

async function withPending(
  deps: ChannelNoticeDeps,
  ...notices: ChannelNotice[]
): Promise<void> {
  await deps.bookmarks.set(ROOM, { processedThrough: 45, notices });
}

// The notice in the channel is where people see what the brain picked up
// and can undo it. One that could not be posted told nobody, so it is the
// one thing about decisions and insights that reaches the Inbox.
describe("a notice the channel never got", () => {
  it("is remembered as failed, and no longer once it is posted", async () => {
    const deps = channel(undefined, "notice-1");
    let signals = 0;
    deps.onPostFailed = (): void => {
      signals++;
    };
    await withPending(deps, pending);

    await postPendingNotices(deps, ROOM);
    expect(signals).toBe(1);
    expect((await deps.bookmarks.get(ROOM))?.notices).toEqual([
      {
        ...pending,
        failedAt: NOW.toISOString(),
        tried: {
          at: NOW.toISOString(),
          posts: [
            {
              title: "Picked up from this channel",
              lines: [
                "Decision: Keep the company field",
                "Insight: The mail server dropped sign-ups",
              ],
            },
          ],
        },
      },
    ]);

    await postPendingNotices(deps, ROOM);
    expect((await deps.bookmarks.get(ROOM))?.notices).toEqual([
      { ...pending, postedMessageId: "notice-1" },
    ]);
    expect(signals).toBe(1);
  });

  it("becomes an Inbox item saying which channel was not told, and about how much", async () => {
    const deps = channel(undefined);
    await withPending(deps, pending);
    await postPendingNotices(deps, ROOM);
    const source = channelNoticeInboxSource(deps);

    expect(source.sourceId).toBe("channel-notices");
    expect(await source.list()).toEqual([
      {
        id: `40-45@${ROOM}`,
        title: "#product may not have been told about 2 entries",
        summary:
          "The brain could not confirm that its notice is in the channel, so people there may not have seen what it picked up or could undo it. If it is not there, post it.",
        receivedAt: NOW.toISOString(),
        urgency: "normal",
        // Where its entries are in Memory: the channel, opened on the first.
        followUps: [
          {
            kind: "open-in-memory",
            context: { channel: "discord:guild-1:1466", selected: "d-1" },
          },
        ],
        actions: [{ id: "post", label: "Post the notice" }],
      },
    ]);
  });

  it("offers no way into Memory for a notice about board cards alone", async () => {
    const deps = channel(undefined);
    await withPending(deps, {
      key: "40-45",
      cards: [{ id: "card-1", title: "Book the venue" }],
    });
    await postPendingNotices(deps, ROOM);

    const items = await channelNoticeInboxSource(deps).list();

    expect(items.map((item) => [item.title, item.followUps])).toEqual([
      ["#product may not have been told about 1 entry", undefined],
    ]);
  });

  it("counts one entry as one", async () => {
    const deps = channel(undefined);
    await withPending(deps, { ...pending, cards: pending.cards.slice(0, 1) });
    await postPendingNotices(deps, ROOM);

    const [item] = await channelNoticeInboxSource(deps).list();

    expect(item?.title).toBe("#product may not have been told about 1 entry");
  });

  it("leaves out a notice that is posted, and one not tried yet", async () => {
    const deps = channel();
    await withPending(
      deps,
      { ...pending, key: "1-5", postedMessageId: "notice-0" },
      pending,
    );

    expect(await channelNoticeInboxSource(deps).list()).toEqual([]);
  });

  it("shows what the channel would have seen", async () => {
    const deps = channel(undefined);
    await withPending(deps, pending);
    await postPendingNotices(deps, ROOM);

    const detail = await channelNoticeInboxSource(deps).resolveDetail?.(
      `40-45@${ROOM}`,
      admin,
      new AbortController().signal,
    );

    expect(detail).toEqual({
      kind: "plain",
      text: "Picked up from this channel\n\nDecision: Keep the company field\nInsight: The mail server dropped sign-ups",
      truncated: false,
    });
  });

  it("is cleared by posting the notice", async () => {
    const deps = channel(undefined, "notice-1");
    await withPending(deps, pending);
    await postPendingNotices(deps, ROOM);
    const source = channelNoticeInboxSource(deps);

    await source.act(`40-45@${ROOM}`, "post", admin);

    expect(deps.posted).toHaveLength(2);
    expect(deps.posted[1]?.title).toBe("Picked up from this channel");
    // A person who looked decides, where the brain cannot tell.
    expect(deps.posted[1]?.tried?.postIfUnsure).toBe(true);
    expect(await source.list()).toEqual([]);
  });

  it("stays, and says so, when the notice still cannot be posted", async () => {
    const deps = channel(undefined, undefined);
    await withPending(deps, pending);
    await postPendingNotices(deps, ROOM);
    const source = channelNoticeInboxSource(deps);

    await expect(source.act(`40-45@${ROOM}`, "post", admin)).rejects.toThrow(
      "The notice could not be posted in #product.",
    );
    expect(await source.list()).toHaveLength(1);
  });

  it("refuses an action it does not offer, and an item it does not have", async () => {
    const deps = channel(undefined);
    await withPending(deps, pending);
    await postPendingNotices(deps, ROOM);
    const source = channelNoticeInboxSource(deps);

    await expect(source.act(`40-45@${ROOM}`, "drop", admin)).rejects.toThrow(
      "Unknown action",
    );
    await expect(source.act(`9-9@${ROOM}`, "post", admin)).rejects.toThrow(
      "no longer waiting",
    );
  });
});
