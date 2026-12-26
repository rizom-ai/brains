import {
  SYSTEM_CHANNELS,
  conversationMessageAddedChannel,
  firstPartyJobHandler,
  internalFullScope,
  jobProgressChannel,
  type ContentVisibility,
  type FirstPartyJobHandler,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  commentProposeContract,
  roomForgetContract,
  projectNoticesContract,
  inboxChangedChannel,
  spaceNoticeActionContract,
  spaceNoticeContract,
} from "@brains/contracts";
import { ACTION_ITEM_ENTITY_TYPE } from "@brains/action-items";
import { z } from "@brains/utils/zod";
import type { MemoryContext } from "../memory-context";
import { ChannelClaimExtractor, type ClaimKind } from "./claim-extractor";
import { ChannelCommentExtractor } from "./comment-extractor";
import { entryLinkedIn, type CommentPickupDeps } from "./comments";
import {
  ChannelActionItemExtractor,
  type BrainMember,
  type PositionedMessage,
} from "./extractor";
import {
  postAllPendingNotices,
  postPendingNotices,
  noticeContent,
  type ChannelNoticeDeps,
} from "./notice";
import { channelNoticeInboxSource } from "./notice-inbox";
import {
  channelBookmarks,
  pickUpChannel,
  type ChannelPickupResult,
  type PickupGroup,
} from "./pickup";
import type { PickupProject } from "../memory-projects";
import {
  CHANNEL_ACTION_ITEMS_JOB_TYPE,
  catchUpChannels,
  channelPickupJob,
  channelPickupJobDataSchema,
  finishedPickupOf,
  wakeUpChannel,
  type ChannelTriggerDeps,
} from "./trigger";
import { claimEntityType } from "./own-claims";
import { undoNoticeCard } from "./undo";
import { forgetRead } from "./forget";

/** What the channel pickup reaches through the package's runtime. */
type ChannelRuntime = Pick<
  ServiceRuntime,
  | "classRuntimeState"
  | "executionOnly"
  | "inboxSource"
  | "assignableMembers"
  | "peopleGroup"
  | "spaces"
  | "jobs"
  | "listen"
  | "messaging"
  | "answer"
  | "evalHandler"
  | "recurringCheck"
>;

const evalChannelMessagesSchema = z.array(
  z.object({
    speaker: z.string().min(1),
    /** The speaker's brain account, when they have one. */
    userId: z.string().min(1).optional(),
    content: z.string(),
    /** Part of a conversation with the brain, e.g. an @mention. */
    withBrain: z.boolean().default(false),
    /** Said by a guest: the model is not shown what it says. */
    guest: z.boolean().default(false),
  }),
);

const evalChannelDecisionsInputSchema = z.object({
  /** How many leading messages an earlier run already processed. */
  processedThrough: z.number().int().min(0).default(0),
  /** Decisions earlier messages settled. */
  decisions: z
    .array(z.object({ title: z.string().min(1), text: z.string().min(1) }))
    .default([]),
  /** Insights earlier messages reached, named after the decisions: insight-1… */
  recordedInsights: z
    .array(z.object({ title: z.string().min(1), text: z.string().min(1) }))
    .default([]),
  /** Whether insights are picked up beside decisions. */
  insights: z.boolean().default(false),
  messages: evalChannelMessagesSchema,
});

const evalChannelCommentsInputSchema = z.object({
  /** How many leading messages an earlier run already processed. */
  processedThrough: z.number().int().min(0).default(0),
  /** The entry the channel is talking about. */
  entry: z.object({
    title: z.string().min(1).optional(),
    content: z.string().min(1),
  }),
  messages: evalChannelMessagesSchema,
});

const evalChannelInputSchema = z.object({
  /** How many leading messages an earlier run already processed. */
  processedThrough: z.number().int().min(0).default(0),
  /** Open cards earlier messages made, named card-1, card-2… */
  cards: z
    .array(
      z.object({
        title: z.string().min(1),
        text: z.string().min(1),
        owner: z.string().min(1).optional(),
        dueDate: z.iso.date().optional(),
      }),
    )
    .default([]),
  /** The brain's members by name; their account ids are derived from it. */
  members: z.array(z.string().min(1)).default([]),
  messages: evalChannelMessagesSchema,
});

/** An eval member's account id, as a speaker's `userId` names it. */
function evalMemberId(name: string): string {
  return `usr_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
}

/** Channel messages as stored: positioned, each with its speaker. */
function evalChannelMessages(
  messages: z.output<typeof evalChannelMessagesSchema>,
): PositionedMessage[] {
  return messages.map((entry, index) => ({
    position: index + 1,
    withBrain: entry.withBrain,
    guestWords: entry.guest,
    message: {
      id: `eval-channel-${index + 1}`,
      conversationId: "eval-channel",
      role: "user",
      content: entry.content,
      timestamp: new Date(Date.UTC(2026, 9, 23, 9, index)).toISOString(),
      metadata: {
        actor: {
          identity: entry.userId
            ? { kind: "user", userId: entry.userId }
            : { kind: "external", externalActorId: `ext_${entry.speaker}` },
          interfaceType: "discord",
          role: "user",
          displayName: entry.speaker,
        },
      },
    },
  }));
}

/**
 * The job that turns a space conversation's new messages into cards, in
 * every process, under conversation-memory:channel-action-items.
 */
export function channelPickupJobHandler(
  runtime: Pick<
    ChannelRuntime,
    "classRuntimeState" | "assignableMembers" | "peopleGroup" | "messaging"
  >,
  context: Pick<
    MemoryContext,
    "logger" | "entityService" | "conversations" | "ai" | "projects"
  >,
  options: {
    visibility: ContentVisibility;
    captureInsights: boolean;
    captureComments?: boolean | undefined;
    enabled: () => Promise<boolean>;
  },
): FirstPartyJobHandler {
  const comments: CommentPickupDeps = {
    extractor: new ChannelCommentExtractor(
      context,
      context.logger.child("ChannelCommentExtractor"),
    ),
    about: entryLinkedIn,
    // A link in a conversation is no permission to show the model a
    // restricted entry. The entry's own room is about it already.
    entry: async ({ entityType, id }, inItsRoom) => {
      const entry = await context.entityService.getEntity({
        entityType,
        id,
        visibilityScope: inItsRoom ? ENTRY_ROOM_SCOPE : "shared",
        source: true,
      });
      const title = entry?.metadata["title"];
      return entry
        ? {
            entityType,
            id,
            ...(typeof title === "string" ? { title } : {}),
            content: entry.content,
          }
        : undefined;
    },
    // A brain that keeps no comments has nobody to answer: nothing is proposed.
    propose: async (proposal) => {
      const answer = await runtime.messaging.request(
        commentProposeContract,
        proposal,
      );
      return answer.status === "answered" ? answer.data.outcome : undefined;
    },
  };
  const deps = {
    ...(options.captureComments && { comments }),
    conversations: context.conversations,
    bookmarks: channelBookmarks(runtime.classRuntimeState),
    project: async (id: string): Promise<PickupProject | undefined> => {
      const grouping = await context.projects?.();
      if (!grouping) return undefined;
      // A conversation's group is not permission to reveal a restricted brief.
      const brief = await context.entityService.getEntity({
        entityType: "project",
        id,
        visibilityScope: "shared",
      });
      const fields = brief?.metadata;
      const value = fields?.["value"];
      if (
        fields?.["grouping"] !== grouping.key ||
        fields["phase"] === "archived" ||
        typeof value !== "string" ||
        !value.trim() ||
        value.length > 160 ||
        (grouping.values && !grouping.values.includes(value))
      )
        return undefined;
      return { field: grouping.field, value, types: grouping.types };
    },
    members: (): Promise<BrainMember[]> => runtime.assignableMembers(),
    group: (groupId: string): Promise<PickupGroup | undefined> =>
      runtime.peopleGroup(groupId),
    extractor: new ChannelActionItemExtractor(
      context,
      context.logger.child("ChannelActionItemExtractor"),
    ),
    claims: {
      extractor: new ChannelClaimExtractor(
        context,
        context.logger.child("ChannelClaimExtractor"),
      ),
      insights: options.captureInsights,
    },
    entityService: context.entityService,
    visibility: options.visibility,
  };
  return firstPartyJobHandler({
    type: CHANNEL_ACTION_ITEMS_JOB_TYPE,
    input: channelPickupJobDataSchema,
    process: async ({ input, jobId }): Promise<ChannelPickupResult> =>
      (await options.enabled())
        ? pickUpChannel(deps, input.conversationId, jobId)
        : { status: "paused" },
  });
}

const ENTRY_ROOM_SCOPE = internalFullScope(
  "a room about an entry proposes comments on it; who sees one is decided by the entry",
);

/**
 * Action items picked up from configured chat spaces: the pickup job,
 * woken by each stored message, with a catch-up at startup and daily so a
 * lost wake-up only delays a batch. The web process, where the chat app
 * runs, posts each batch's notice when it hears the pickup finish, and at
 * startup whatever a restart left pending; an Undo on a notice takes its
 * card back. A notice that could not be posted is an Inbox item until it is.
 */
export function registerChannelActionItems(
  runtime: ChannelRuntime,
  context: Pick<
    MemoryContext,
    "logger" | "entityService" | "conversations" | "ai"
  >,
  options: {
    visibility: ContentVisibility;
    captureInsights: boolean;
    enabled: () => Promise<boolean>;
  },
): void {
  const bookmarks = channelBookmarks(runtime.classRuntimeState);
  const trigger: ChannelTriggerDeps = {
    conversations: context.conversations,
    spaces: runtime.spaces,
    bookmarks,
    enqueue: async (conversationId) => {
      await runtime.jobs.enqueue(channelPickupJob(conversationId));
    },
  };
  runtime.listen(conversationMessageAddedChannel, async ({ payload }) => {
    if (await options.enabled()) await wakeUpChannel(trigger, payload);
  });
  const notices: ChannelNoticeDeps = {
    onPostFailed: () => {
      void runtime.messaging
        .broadcast(inboxChangedChannel, { sourceId: "channel-notices" })
        .catch(() =>
          context.logger.warn("Channel notice Inbox signal unavailable"),
        );
    },
    conversations: context.conversations,
    bookmarks,
    cardExists: async (id, kind): Promise<boolean> =>
      (await context.entityService.getEntity({
        entityType: kind ? claimEntityType(kind) : ACTION_ITEM_ENTITY_TYPE,
        id,
        visibilityScope: internalFullScope(
          "card existence check for channel notices",
        ),
      })) !== null,
    post: async (request) => {
      const posted = await runtime.messaging.request(
        spaceNoticeContract,
        request,
      );
      return posted.status === "answered" ? posted.data.messageId : undefined;
    },
  };
  // A notice that could not be posted told nobody; the Inbox says so.
  if (!runtime.executionOnly) {
    runtime.inboxSource(channelNoticeInboxSource(notices));
  }
  // Only posted notices for the exact Matrix event ids read as the signed-in member.
  runtime.answer(projectNoticesContract, async ({ request }) => {
    const conversationId = `matrix-matrix:${encodeURIComponent(request.roomId)}`;
    const bookmark = await bookmarks.get(conversationId);
    const results = [];
    for (const notice of bookmark?.notices ?? []) {
      const id = notice.postedMessageId;
      if (!notice.projectRoom || !id || !request.messageIds.includes(id))
        continue;
      const content = noticeContent(notice);
      if (!request.undo) {
        results.push({ id, notice: content });
        continue;
      }
      if (
        request.messageIds.length !== 1 ||
        !content.actions.some((item) => item.value === request.undo?.value)
      )
        return [];
      const result = await undoNoticeCard(
        {
          bookmarks,
          entityService: context.entityService,
          visibility: options.visibility,
        },
        { conversationId, noticeMessageId: id, ...request.undo },
      );
      return result ? [{ id, notice: result }] : [];
    }
    return results;
  });
  // Every plugin hears the click; only the notice's poster has new content.
  runtime.answer(
    spaceNoticeActionContract,
    async ({ request }) =>
      (await undoNoticeCard(
        {
          bookmarks,
          entityService: context.entityService,
          // A group's records are restricted whatever the team's are.
          visibility: "restricted",
        },
        request,
      )) ?? null,
  );
  runtime.listen(jobProgressChannel, async ({ payload }) => {
    const conversationId = finishedPickupOf(payload);
    if (!conversationId) return;
    await postPendingNotices(notices, conversationId);
    await forgetRead(
      {
        bookmarks,
        forget: async (messageIds) =>
          (await runtime.messaging.request(roomForgetContract, { messageIds }))
            .status === "answered",
      },
      conversationId,
    );
  });
  runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
    await postAllPendingNotices(notices);
    if (await options.enabled()) await catchUpChannels(trigger);
  });
  runtime.evalHandler("extractChannelActionItems", async (input: unknown) => {
    const parsed = evalChannelInputSchema.parse(input);
    const positioned = evalChannelMessages(parsed.messages);
    const { items, updates, withdrawals } =
      await new ChannelActionItemExtractor(
        context,
        context.logger.child("ChannelActionItemExtractor"),
      ).extract({
        context: positioned.slice(0, parsed.processedThrough),
        fresh: positioned.slice(parsed.processedThrough),
        cards: parsed.cards.map((card, index) => ({
          ...card,
          id: `card-${index + 1}`,
        })),
        members: parsed.members.map((name) => ({
          id: evalMemberId(name),
          name,
        })),
      });
    return {
      count: items.length,
      items: items.map((item) => ({
        title: item.title,
        text: item.text,
        message: item.sourcePosition,
        owner: item.owner?.name ?? "nobody",
        due: item.dueDate ?? "none",
      })),
      updates: updates.map((update) => ({
        card: update.cardId,
        title: update.title,
        text: update.text,
        message: update.sourcePosition,
        owner:
          typeof update.owner === "string" ? update.owner : update.owner.name,
        due: update.dueDate,
      })),
      withdrawals: withdrawals.map((withdrawal) => ({
        card: withdrawal.cardId,
        message: withdrawal.sourcePosition,
      })),
    };
  });
  runtime.evalHandler("extractChannelComments", async (input: unknown) => {
    const parsed = evalChannelCommentsInputSchema.parse(input);
    const positioned = evalChannelMessages(parsed.messages);
    const { comments } = await new ChannelCommentExtractor(
      context,
      context.logger.child("ChannelCommentExtractor"),
    ).extract({
      entry: { entityType: "note", id: "eval-entry", ...parsed.entry },
      context: positioned.slice(0, parsed.processedThrough),
      fresh: positioned.slice(parsed.processedThrough),
    });
    return {
      count: comments.length,
      comments: comments.map((comment) => ({
        quote: comment.quote,
        message: comment.sourcePosition,
        remarks: comment.remarks.length,
        by: comment.remarks.map(({ name }) => name).join(", "),
        said: comment.remarks.map(({ text }) => text).join("\n"),
      })),
    };
  });
  runtime.evalHandler("extractChannelDecisions", async (input: unknown) => {
    const parsed = evalChannelDecisionsInputSchema.parse(input);
    const positioned = evalChannelMessages(parsed.messages);
    const { claims } = await new ChannelClaimExtractor(
      context,
      context.logger.child("ChannelClaimExtractor"),
    ).extract({
      context: positioned.slice(0, parsed.processedThrough),
      fresh: positioned.slice(parsed.processedThrough),
      recorded: [
        ...parsed.decisions.map((decision, index) => ({
          ...decision,
          kind: "decision" as const,
          id: `decision-${index + 1}`,
        })),
        ...parsed.recordedInsights.map((insight, index) => ({
          ...insight,
          kind: "insight" as const,
          id: `insight-${index + 1}`,
        })),
      ],
      insights: parsed.insights,
    });
    const reported = (kind: ClaimKind): Record<string, unknown>[] =>
      claims
        .filter((claim) => claim.kind === kind)
        .map((claim) => ({
          title: claim.title,
          text: claim.text,
          message: claim.sourcePosition,
          replaces: claim.replaces?.id ?? "none",
          // Names in order, as one line an eval can match.
          [kind === "insight" ? "statedBy" : "decidedBy"]:
            claim.by
              .map((person) => person.displayName ?? "")
              .sort()
              .join(", ") || "nobody",
        }));
    const decisions = reported("decision");
    const insights = reported("insight");
    return {
      count: decisions.length,
      decisions,
      insightCount: insights.length,
      insights,
    };
  });
  runtime.recurringCheck({
    id: "channel-action-items-catch-up",
    cadence: "daily",
    deliverAlerts: false,
    includeInInbox: false,
    run: async () => {
      if (await options.enabled()) await catchUpChannels(trigger);
      return {};
    },
  });
}
