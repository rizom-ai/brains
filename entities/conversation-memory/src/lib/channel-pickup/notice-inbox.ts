import { channelLabel } from "@brains/action-items";
import type {
  Conversation,
  InboxItem,
  InboxItemDetail,
  InboxSource,
} from "@brains/sdk/internal/service-runtime";
import {
  DRAIN_LIMIT,
  noticeContent,
  postNotice,
  type ChannelNoticeDeps,
} from "./notice";
import type { ChannelNotice } from "./bookmark";

const POST = "post";

/** The follow-up that opens Memory on a notice's channel and first entry. */
export const OPEN_IN_MEMORY = "open-in-memory";

/** An item names its notice and its conversation: "<key>@<conversationId>". */
function itemId(conversationId: string, notice: ChannelNotice): string {
  return `${notice.key}@${conversationId}`;
}

function placeOf(conversation: Conversation): string {
  return channelLabel(conversation.channelName, conversation.channelId);
}

/** The notices of a conversation that a post failed for and none succeeded. */
async function untold(
  deps: ChannelNoticeDeps,
  conversation: Conversation,
): Promise<ChannelNotice[]> {
  const bookmark = await deps.bookmarks.get(conversation.id);
  return (bookmark?.notices ?? []).filter(
    (notice) => notice.failedAt && !notice.postedMessageId,
  );
}

async function find(
  deps: ChannelNoticeDeps,
  id: string,
): Promise<{ conversation: Conversation; notice: ChannelNotice }> {
  const at = id.indexOf("@");
  const conversation =
    at > 0 ? await deps.conversations.get(id.slice(at + 1)) : null;
  const notice = conversation
    ? (await untold(deps, conversation)).find(
        (candidate) => candidate.key === id.slice(0, at),
      )
    : undefined;
  if (!conversation || !notice) {
    throw new Error("This notice is no longer waiting to be posted.");
  }
  return { conversation, notice };
}

/**
 * Notices the channel never got, as Inbox items. The notice is where people
 * see what the brain picked up and can undo it, so one that could not be
 * posted told nobody; posting it clears the item. Nothing else about
 * decisions and insights reaches the Inbox.
 */
export function channelNoticeInboxSource(deps: ChannelNoticeDeps): InboxSource {
  return {
    sourceId: "channel-notices",
    displayName: "Channel notices",
    list: async (): Promise<InboxItem[]> => {
      const conversations = await deps.conversations.list({
        limit: DRAIN_LIMIT,
      });
      const items = await Promise.all(
        conversations.map(async (conversation) =>
          (await untold(deps, conversation)).map((notice): InboxItem => {
            const count = notice.cards.length;
            // The first decision or insight it covers; cards are on the Board.
            const entry = notice.cards.find((card) => card.kind);
            return {
              id: itemId(conversation.id, notice),
              title: `${placeOf(conversation)} may not have been told about ${count} ${count === 1 ? "entry" : "entries"}`,
              summary:
                "The brain could not confirm that its notice is in the channel, so people there may not have seen what it picked up or could undo it. If it is not there, post it.",
              receivedAt: notice.failedAt ?? new Date(0).toISOString(),
              urgency: "normal",
              ...(entry
                ? {
                    followUps: [
                      {
                        kind: OPEN_IN_MEMORY,
                        context: {
                          channel: conversation.channelId,
                          selected: entry.id,
                        },
                      },
                    ],
                  }
                : {}),
              actions: [{ id: POST, label: "Post the notice" }],
            };
          }),
        ),
      );
      return items.flat();
    },
    resolveDetail: async (id): Promise<InboxItemDetail> => {
      const { notice } = await find(deps, id);
      const { title, lines } = noticeContent(notice);
      return {
        kind: "plain",
        text: [title, "", ...lines].join("\n"),
        truncated: false,
      };
    },
    act: async (id, actionId): Promise<void> => {
      if (actionId !== POST) throw new Error(`Unknown action: ${actionId}`);
      const { conversation, notice } = await find(deps, id);
      if (
        !(await postNotice(deps, conversation, notice.key, { asked: true }))
      ) {
        throw new Error(
          `The notice could not be posted in ${placeOf(conversation)}.`,
        );
      }
    },
  };
}
