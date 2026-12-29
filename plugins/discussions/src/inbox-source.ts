import type {
  DiscussionComment,
  DiscussionDetailRequest,
} from "@brains/contracts";
import type {
  InboxActor,
  InboxItem,
  InboxItemDetail,
  InboxSource,
} from "@brains/sdk/internal/service-runtime";
import { truncateText } from "@brains/utils/string-utils";
import { isOpen } from "./discussion-machine";
import {
  DISCUSSION_ENTITY_TYPE,
  type DiscussionMetadata,
} from "./entity/schema";
import type { DiscussionKeeper } from "./keeper";

/** How many of a thread's newest comments its detail shows. */
const DETAIL_COMMENTS = 20;
/** The most text a thread's detail holds. */
const DETAIL_LIMIT = 40_000;

/** Asks a thread's source for its newest comments; none when it has none to give. */
export type DiscussionComments = (
  request: DiscussionDetailRequest,
) => Promise<DiscussionComment[] | undefined>;

export interface DiscussionInboxSourceDeps {
  readonly keeper: DiscussionKeeper;
  readonly comments: DiscussionComments;
}

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** Where it links, without the scheme: `paperstage.tech/essays/x`. */
const linkLabel = (url: string): string => url.replace(/^https?:\/\//, "");

function summaryOf(metadata: DiscussionMetadata): string {
  const fresh =
    metadata.seenCommentCount === undefined
      ? "New thread"
      : `${metadata.commentCount - metadata.seenCommentCount} new`;
  return [
    fresh,
    ...(metadata.points !== undefined
      ? [plural(metadata.points, "point")]
      : []),
    plural(metadata.commentCount, "comment"),
    linkLabel(metadata.matchedUrl),
  ].join(" · ");
}

/** `2026-12-09 16:30 UTC`. */
const when = (iso: string): string =>
  `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

/**
 * Discussions of the brain's work elsewhere as Inbox items: a thread is
 * listed while it is new or has comments the Anchor has not seen. Done
 * quiets it until more comments arrive; Dismiss quiets it for good. Its
 * detail is the newest comments, read from its source when it is opened.
 */
export class DiscussionInboxSource implements InboxSource {
  readonly sourceId: string = "discussions";
  readonly watchedEntityType: string = DISCUSSION_ENTITY_TYPE;
  readonly displayName: string = "Discussions";
  private readonly deps: DiscussionInboxSourceDeps;

  constructor(deps: DiscussionInboxSourceDeps) {
    this.deps = deps;
  }

  async list(): Promise<InboxItem[]> {
    const entities = await this.deps.keeper.listUndismissed();
    return entities
      .filter((entity) => isOpen(entity.metadata))
      .map((entity): InboxItem => {
        const { metadata } = entity;
        return {
          id: entity.id,
          title: truncateText(`${metadata.sourceName}: ${metadata.title}`, 157),
          summary: truncateText(summaryOf(metadata), 997),
          receivedAt: metadata.latestCommentAt ?? metadata.createdAt,
          urgency: "normal",
          entityRef: {
            entityType: DISCUSSION_ENTITY_TYPE,
            entityId: entity.id,
          },
          actions: [
            { id: "done", label: "Done" },
            { id: "dismiss", label: "Dismiss", confirm: true },
          ],
        };
      })
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  }

  async resolveDetail(
    itemId: string,
    _actor: InboxActor,
    signal: AbortSignal,
  ): Promise<InboxItemDetail> {
    signal.throwIfAborted();
    const entity = await this.deps.keeper.get(itemId);
    if (!entity) throw new Error("Discussion unavailable");
    const { metadata } = entity;
    const comments = await this.deps.comments({
      source: metadata.source,
      externalId: metadata.externalId,
      limit: DETAIL_COMMENTS,
    });
    signal.throwIfAborted();
    const header = [
      metadata.title,
      metadata.url,
      `Links to ${metadata.matchedUrl}`,
      "",
    ];
    const body =
      comments && comments.length > 0
        ? comments.map(
            (comment) =>
              `${comment.author} · ${when(comment.createdAt)}\n${comment.text}`,
          )
        : ["No comments to show."];
    const text = [...header, body.join("\n\n")].join("\n");
    return text.length > DETAIL_LIMIT
      ? {
          kind: "plain",
          text: truncateText(text, DETAIL_LIMIT - 3),
          truncated: true,
        }
      : { kind: "plain", text, truncated: false };
  }

  async act(
    itemId: string,
    actionId: string,
    _actor: InboxActor,
  ): Promise<void> {
    if (actionId === "done") return this.deps.keeper.markSeen(itemId);
    if (actionId === "dismiss") return this.deps.keeper.dismiss(itemId);
    throw new Error("Invalid discussions inbox action");
  }
}
