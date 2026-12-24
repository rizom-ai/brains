import { formatShortDate } from "@brains/action-items";
import {
  SPACE_NOTICE_VALUE_LIMIT,
  type SpaceNoticeContent,
  type SpaceNoticeRequest,
} from "@brains/contracts";
import type {
  ClassRuntimeStateStore,
  Conversation,
  ServiceConversations,
} from "@brains/sdk/internal/service-runtime";
import {
  updateBookmark,
  type ChannelBookmark,
  type ChannelNotice,
} from "./pickup";

const PIN = "📌";
const POSTING_TIMEOUT_MS = 2 * 60 * 1000;
const LABEL_LIMIT = 80;

export interface ChannelNoticeDeps {
  conversations: Pick<ServiceConversations, "get" | "list">;
  bookmarks: ClassRuntimeStateStore<ChannelBookmark>;
  /**
   * Whether what a line announces is still there, a card on the board or a
   * recorded decision or insight; one deleted since is not announced.
   */
  cardExists: (id: string, kind?: NoticeCard["kind"]) => Promise<boolean>;
  /** Post a space notice; the posted message's id, or undefined when it failed. */
  post: (request: SpaceNoticeRequest) => Promise<string | undefined>;
  onPostFailed?: () => void;
  now?: () => Date;
}

function undoLabel(title: string): string {
  const label = `Undo: ${title}`;
  return label.length <= LABEL_LIMIT
    ? label
    : `${label.slice(0, LABEL_LIMIT - 1)}…`;
}

type NoticeCard = ChannelNotice["cards"][number];

/** How a kind of claim is named on a notice. */
function claimNoun(kind: NonNullable<NoticeCard["kind"]>): string {
  return kind === "insight" ? "Insight" : "Decision";
}

function claimLine(
  card: NoticeCard,
  kind: NonNullable<NoticeCard["kind"]>,
  /** Whether the title says already what it is. */
  isNamed: boolean,
): string {
  if (card.undo?.outcome === "removed") {
    return `~~${card.title}~~ · removed by ${card.undo.by}`;
  }
  if (card.change === "superseded") return `Superseded: ~~${card.title}~~`;
  const named = isNamed ? card.title : `${claimNoun(kind)}: ${card.title}`;
  return card.undo?.outcome === "kept"
    ? `${named} · kept: edited since`
    : named;
}

/**
 * What a notice is headed with: by what it holds. Cards alone say what
 * happened on the board, decisions or insights alone say what was recorded,
 * and a notice that mixes kinds says only where it came from.
 */
function noticeTitle({ cards, forGroup }: ChannelNotice): string {
  const kinds = new Set(
    cards.flatMap((card) => (card.kind ? [card.kind] : [])),
  );
  const claims = cards.filter((card) => card.kind).length;
  // Its members do not see it on the board, which is the team's.
  if (forGroup) return "Kept for this group";
  if (claims === 0) {
    return cards.every((card) => !card.change)
      ? "Added to the board"
      : "Board updated";
  }
  const [kind] = kinds;
  if (claims < cards.length || kinds.size > 1 || !kind) {
    return "Picked up from this channel";
  }
  const noun = claimNoun(kind);
  if (cards.some((card) => card.change)) return `${noun}s updated`;
  return claims === 1 ? `${noun} recorded` : `${noun}s recorded`;
}

function cardLine(card: NoticeCard, title: string): string {
  if (card.kind) {
    const isNamed = title.startsWith(claimNoun(card.kind));
    return claimLine(card, card.kind, isNamed);
  }
  const named = [
    card.title,
    card.owner,
    card.dueDate ? `due ${formatShortDate(card.dueDate)}` : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
  if (card.undo?.outcome === "removed") {
    return `~~${card.title}~~ · removed by ${card.undo.by}`;
  }
  if (card.undo?.outcome === "kept") {
    return `${named} · kept: changed on the board`;
  }
  if (card.change === "updated") return `Updated: ${named}`;
  if (card.change === "withdrawn") return `Withdrawn: ~~${card.title}~~`;
  return named;
}

/**
 * What the notice reads: a line per card, and an Undo for each card still on
 * the board that nobody has undone yet. A card whose id no button can carry
 * is listed without one.
 */
export function noticeContent(notice: ChannelNotice): SpaceNoticeContent {
  const title = noticeTitle(notice);
  return {
    title,
    lines: notice.cards.map((card) => cardLine(card, title)),
    actions: notice.cards
      .filter(
        (card) =>
          !card.undo &&
          card.change !== "withdrawn" &&
          card.change !== "superseded" &&
          card.id.length <= SPACE_NOTICE_VALUE_LIMIT,
      )
      .map((card) => ({ label: undoLabel(card.title), value: card.id })),
  };
}

/** The notice as the chat interface posts it, pinning the messages it is about. */
export function noticeRequest(
  conversation: Conversation,
  notice: ChannelNotice,
): SpaceNoticeRequest {
  const sources = [
    ...new Set(notice.cards.flatMap((card) => card.sourceMessageId ?? [])),
  ];
  return {
    ...noticeContent(notice),
    ...(notice.groupId && { groupId: notice.groupId }),
    channelId: conversation.channelId,
    interfaceType: conversation.interfaceType,
    reactions: sources.map((messageId) => ({ messageId, emoji: PIN })),
  };
}

/** A bookmark with one of its notices changed; undefined to leave it be. */
export function withNotice(
  bookmark: ChannelBookmark | null,
  key: string,
  change: (notice: ChannelNotice) => ChannelNotice | undefined,
): ChannelBookmark | undefined {
  const notice = bookmark?.notices?.find((candidate) => candidate.key === key);
  if (!bookmark || !notice) return undefined;
  const changed = change(notice);
  if (!changed) return undefined;
  return {
    ...bookmark,
    notices: (bookmark.notices ?? []).map((candidate) =>
      candidate.key === key ? changed : candidate,
    ),
  };
}

/** Post one notice, claiming it first so a concurrent drain skips it. */
export async function postNotice(
  deps: ChannelNoticeDeps,
  conversation: Conversation,
  key: string,
): Promise<boolean> {
  const now = deps.now?.() ?? new Date();
  const postingAt = now.toISOString();
  const ownsPost = (notice: ChannelNotice): boolean =>
    notice.key === key &&
    !notice.postedMessageId &&
    notice.postingAt === postingAt;
  const claimed = await updateBookmark(deps.bookmarks, conversation.id, (b) =>
    withNotice(b, key, (notice) => {
      if (notice.postedMessageId) return undefined;
      if (
        notice.postingAt &&
        now.getTime() - Date.parse(notice.postingAt) < POSTING_TIMEOUT_MS
      ) {
        return undefined;
      }
      return { ...notice, postingAt };
    }),
  );
  if (!claimed) return false;

  const latest = await deps.bookmarks.get(conversation.id);
  const pending = latest?.notices?.find(ownsPost);
  if (!pending) return false;
  // A card deleted since the batch is not announced; a withdrawn one is gone
  // by design and still is. A notice with nothing left is dropped.
  const present = await Promise.all(
    pending.cards.map(
      async (card) =>
        card.change === "withdrawn" ||
        (await deps.cardExists(card.id, card.kind)),
    ),
  );
  const notice = {
    ...pending,
    cards: pending.cards.filter((_card, index) => present[index]),
  };
  if (notice.cards.length === 0) {
    await updateBookmark(deps.bookmarks, conversation.id, (b) =>
      b?.notices?.some(ownsPost)
        ? {
            ...b,
            notices: b.notices.filter((candidate) => candidate.key !== key),
          }
        : undefined,
    );
    return false;
  }
  // A failed post is not lost: the notice stays pending (its claim is
  // released below) and the next drain, on the next batch or start, retries.
  // Until one succeeds it is marked failed, which the Inbox shows.
  const current = await deps.bookmarks.get(conversation.id);
  if (!current?.notices?.some(ownsPost)) return false;
  // A group marker without an audience is not permission to post to the team.
  const messageId =
    notice.forGroup && !notice.groupId
      ? undefined
      : await deps
          .post(noticeRequest(conversation, notice))
          .catch(() => undefined);
  const recorded = await updateBookmark(deps.bookmarks, conversation.id, (b) =>
    withNotice(b, key, (latest) => {
      if (!ownsPost(latest)) return undefined;
      const { postingAt: _postingAt, failedAt: _failedAt, ...rest } = latest;
      return messageId
        ? { ...rest, cards: notice.cards, postedMessageId: messageId }
        : { ...rest, failedAt: postingAt };
    }),
  );
  if (recorded && !messageId) deps.onPostFailed?.();
  return recorded && messageId !== undefined;
}

/** Post a space conversation's pending notices, oldest first. */
export async function postPendingNotices(
  deps: ChannelNoticeDeps,
  conversationId: string,
): Promise<number> {
  const conversation = await deps.conversations.get(conversationId);
  const bookmark = await deps.bookmarks.get(conversationId);
  if (!conversation || !bookmark) return 0;
  const keys = (bookmark.notices ?? [])
    .filter((notice) => !notice.postedMessageId)
    .map((notice) => notice.key);
  const posted = await keys.reduce<Promise<number>>(
    async (count, key) =>
      (await count) + ((await postNotice(deps, conversation, key)) ? 1 : 0),
    Promise.resolve(0),
  );
  return posted;
}

/** How many conversations a start-up drain looks at, newest active first. */
export const DRAIN_LIMIT = 500;

/** Post every conversation's pending notices, e.g. after a restart. */
export async function postAllPendingNotices(
  deps: ChannelNoticeDeps,
): Promise<number> {
  const conversations = await deps.conversations.list({ limit: DRAIN_LIMIT });
  const counts = await conversations.reduce<Promise<number>>(
    async (total, conversation) =>
      (await total) + (await postPendingNotices(deps, conversation.id)),
    Promise.resolve(0),
  );
  return counts;
}
