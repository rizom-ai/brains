import { SPACE_NOTICE_ITEM_LIMIT } from "@brains/contracts";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  actionItemText,
  actionItemTitle,
  createActionItem,
  flatId,
  isBoardOwned,
  reviseActionItem,
  withdrawActionItem,
  type ActionItemAssigneeMember,
} from "@brains/action-items";
import {
  conversationMessageMetadataSchema,
  groupHeldMessageIds,
  isFromSharedCopy,
  outsidePeerContent,
  type ClassRuntimeState,
  type ClassRuntimeStateStore,
  type ContentVisibility,
  type ServiceConversations,
} from "@brains/sdk/internal/service-runtime";
import type { MemoryEntityService } from "../memory-context";
import { z } from "@brains/utils/zod";
import type { PickupProject } from "../memory-projects";
import type { ChannelClaimExtractor } from "./claim-extractor";
import {
  chatMessageIdOf,
  commentsOnlyFor,
  entryOf,
  groupOf,
  markGuestWords,
  sourcePositionOf,
} from "./messages";
import { claimEntityType, pickUpClaims } from "./claims";
import { proposeComments, type CommentPickupDeps } from "./comments";
import type {
  BrainMember,
  ChannelActionItemExtractor,
  FoundActionItem,
  OwnCard,
  PositionedMessage,
} from "./extractor";

type ChannelNoticeSchema = z.ZodObject<{
  key: z.ZodString;
  forGroup: z.ZodOptional<z.ZodBoolean>;
  groupId: z.ZodOptional<z.ZodString>;
  cards: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      kind: z.ZodOptional<
        z.ZodEnum<{ decision: "decision"; insight: "insight" }>
      >;
      title: z.ZodString;
      owner: z.ZodOptional<z.ZodString>;
      dueDate: z.ZodOptional<z.ZodString>;
      sourceMessageId: z.ZodOptional<z.ZodString>;
      change: z.ZodOptional<
        z.ZodEnum<{
          updated: "updated";
          withdrawn: "withdrawn";
          superseded: "superseded";
        }>
      >;
      undo: z.ZodOptional<
        z.ZodObject<{
          outcome: z.ZodEnum<{ removed: "removed"; kept: "kept" }>;
          by: z.ZodString;
        }>
      >;
    }>
  >;
  postingAt: z.ZodOptional<z.ZodString>;
  failedAt: z.ZodOptional<z.ZodString>;
  projectRoom: z.ZodOptional<z.ZodBoolean>;
  postedMessageId: z.ZodOptional<z.ZodString>;
}>;

/** The note a batch's cards are announced with, until it is posted. */
const channelNoticeSchema: ChannelNoticeSchema = z.object({
  /** The message range it covers, e.g. "12-17". */
  key: z.string().min(1),
  /** Announced in a group's room: what it lists is that group's alone. */
  forGroup: z.boolean().optional(),
  /** The audience at capture, even if delivery happens much later. */
  groupId: z.string().min(1).optional(),
  cards: z.array(
    z.object({
      id: z.string().min(1),
      /** What the line announces; a card when it says nothing. */
      kind: z.enum(["decision", "insight"]).optional(),
      title: z.string().min(1),
      owner: z.string().min(1).optional(),
      /** When the card is due, as YYYY-MM-DD. */
      dueDate: z.string().min(1).optional(),
      /** The chat message the card was found in, to pin. */
      sourceMessageId: z.string().min(1).optional(),
      /** What the batch did to an own card; absent for a card it added. */
      change: z.enum(["updated", "withdrawn", "superseded"]).optional(),
      /** What someone's Undo did: removed it, or kept it as the board changed it. */
      undo: z
        .object({
          outcome: z.enum(["removed", "kept"]),
          by: z.string().min(1),
        })
        .optional(),
    }),
  ),
  /** When a drain started posting it; a fresh one makes others skip it. */
  postingAt: z.string().optional(),
  /** When a post last failed; the channel has not been told since. */
  failedAt: z.string().optional(),
  /** Set once the chat interface has posted it. */
  projectRoom: z.boolean().optional(),
  postedMessageId: z.string().min(1).optional(),
});

export type ChannelNotice = z.output<typeof channelNoticeSchema>;

type ChannelBookmarkSchema = z.ZodObject<{
  processedThrough: z.ZodNumber;
  claim: z.ZodOptional<
    z.ZodObject<{
      through: z.ZodNumber;
      jobId: z.ZodString;
      at: z.ZodString;
    }>
  >;
  notices: z.ZodOptional<z.ZodArray<ChannelNoticeSchema>>;
  rejected: z.ZodOptional<z.ZodArray<z.ZodString>>;
  own: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  forget: z.ZodOptional<z.ZodArray<z.ZodString>>;
}>;

const channelBookmarkSchema: ChannelBookmarkSchema = z.object({
  /** The last message position handled. */
  processedThrough: z.number().int().min(0),
  /** The run processing the next batch, up to `through`. */
  claim: z
    .object({
      through: z.number().int().min(1),
      jobId: z.string().min(1),
      at: z.string(),
    })
    .optional(),
  /** Notices still to post, and recent posted ones for Undo. */
  notices: z.array(channelNoticeSchema).optional(),
  /** Cards someone took back with Undo; the pickup never writes them again. */
  rejected: z.array(z.string().min(1)).optional(),
  /**
   * The decisions and insights the pickup wrote, by id: the hash of what it
   * wrote. One whose content still has that hash is the pickup's own; one
   * edited since, or not listed here, belongs to whoever edited it. Kept
   * here, not in the entity: its file states nothing a person does not
   * read.
   */
  own: z.record(z.string(), z.string()).optional(),
  /**
   * Messages of a room about an entry, by the chat app's own ids, that were
   * read for comments and are read along with nothing that follows: the chat
   * interface takes what they said out of the store.
   */
  forget: z.array(z.string().min(1)).optional(),
});

/** The most messages one bookmark holds to be forgotten; the oldest go first. */
export const FORGET_KEPT = 500;

export type ChannelBookmark = z.output<typeof channelBookmarkSchema>;

/**
 * Change a bookmark by compare-and-set, re-reading on a concurrent write.
 * `change` returns undefined to leave it as it is.
 */
export async function updateBookmark(
  bookmarks: ClassRuntimeStateStore<ChannelBookmark>,
  conversationId: string,
  change: (current: ChannelBookmark | null) => ChannelBookmark | undefined,
  attempts = 3,
): Promise<boolean> {
  const current = await bookmarks.get(conversationId);
  const next = change(current);
  if (!next) return false;
  const written = current
    ? await bookmarks.compareAndSet(conversationId, current, next)
    : await bookmarks.setIfNotExists(conversationId, next);
  if (written) return true;
  return attempts > 1
    ? updateBookmark(bookmarks, conversationId, change, attempts - 1)
    : false;
}

/** How many posted notices a bookmark keeps, for Undo on recent cards. */
const POSTED_NOTICES_KEPT = 20;

function keptNotices(notices: ChannelNotice[]): ChannelNotice[] {
  const posted = notices.filter((notice) => notice.postedMessageId);
  const recent = new Set(posted.slice(-POSTED_NOTICES_KEPT));
  return notices.filter(
    (notice) => !notice.postedMessageId || recent.has(notice),
  );
}

/** Per space conversation, how far its pickup got, keyed by conversation id. */
export function channelBookmarks(
  runtimeState: ClassRuntimeState,
): ClassRuntimeStateStore<ChannelBookmark> {
  return runtimeState.scoped({
    namespace: "conversation-memory.channel-action-items",
    schema: channelBookmarkSchema,
  });
}

export interface ChannelPickupDeps {
  project?: (id: string) => Promise<PickupProject | undefined>;
  conversations: Pick<
    ServiceConversations,
    "get" | "getMessages" | "countMessages"
  >;
  bookmarks: ClassRuntimeStateStore<ChannelBookmark>;
  extractor: Pick<ChannelActionItemExtractor, "extract">;
  /**
   * Finds the decisions the messages settle and, when insights are picked
   * up, the insights they reach; neither is picked up without it.
   */
  claims?:
    | { extractor: Pick<ChannelClaimExtractor, "extract">; insights: boolean }
    | undefined;
  /**
   * Proposes as comment threads what the messages say about a passage of
   * the entry they are about; nothing is proposed without it.
   */
  comments?: CommentPickupDeps | undefined;
  entityService: Pick<
    MemoryEntityService,
    | "createEntity"
    | "getEntity"
    | "listEntities"
    | "updateEntity"
    | "deleteEntity"
  >;
  /** The visibility the brain gives memory it makes. */
  visibility: ContentVisibility;
  /** The brain's members, who can own the cards the messages name them for. */
  members: () => Promise<BrainMember[]>;
  /** The people group a room is for; none once it is deleted. */
  group: (groupId: string) => Promise<PickupGroup | undefined>;
  now?: () => Date;
  /** How long a claim holds before another run may take it over. */
  claimTimeoutMs?: number;
  /** How many earlier messages the model sees as context. */
  contextSize?: number;
}

/** A people group whose room is read: what is found there is its alone. */
export interface PickupGroup {
  userIds: ReadonlySet<string>;
  /** The record names the group from then on: the hash that replaced, and its
   * new one. Nothing for a record that is gone. */
  share(record: {
    entityType: string;
    id: string;
  }): Promise<{ replaced: string; hash: string } | undefined>;
}

/**
 * What names the records a batch makes. A group's are named apart from the
 * team's, so neither batch reads or changes what the other made.
 */
export function batchKey(conversationId: string, groupId?: string): string {
  return groupId ? flatId(conversationId, "group") : conversationId;
}

export type ChannelPickupResult =
  | {
      status: "processed";
      through: number;
      /** The cards it added. */
      created: string[];
      /** The decisions it recorded, when it picks decisions up. */
      decisions?: string[];
      /** The insights it recorded, when it picks insights up. */
      insights?: string[];
      /** The comment threads it proposed, by key, when it proposes them. */
      proposals?: string[];
    }
  | { status: "up-to-date" }
  | { status: "claimed-elsewhere" }
  | { status: "no-conversation" }
  | { status: "paused" };

const DEFAULT_CLAIM_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_CONTEXT_SIZE = 10;
/** How many of its most recent open cards the model sees. */
const OWN_CARDS_LIMIT = 30;
/** How many taken-back cards a conversation remembers. */
export const REJECTED_KEPT = 500;
/** How many of its most recent decisions and insights a conversation's pickup can still call its own. */
export const OWN_KEPT = 200;

/** A system actor, for a message whose speaker was not recorded. */
const UNKNOWN_SPEAKER = {
  kind: "service",
  serviceId: "conversation-memory",
} as const;

/**
 * Whether a stored message belongs to a conversation with the brain: its
 * answer, or a request the brain's own turn stored (without the space id the
 * channel capture records). The brain acts on those itself.
 */
function isWithBrain(message: PositionedMessage["message"]): boolean {
  if (message.role !== "user") return true;
  const parsed = conversationMessageMetadataSchema.safeParse(message.metadata);
  return !parsed.success || !parsed.data.spaceId;
}

/**
 * The channel's name: as the newest message records it, since a conversation
 * keeps the name it was started with (once only the channel's id); never the
 * id itself.
 */
async function channelNameOf(
  positioned: PositionedMessage[],
  conversation: {
    id: string;
    channelId: string;
    channelName?: string | undefined;
  },
  conversations: ChannelPickupDeps["conversations"],
): Promise<string | undefined> {
  const named = [...positioned]
    .reverse()
    .map(
      ({ message }) =>
        conversationMessageMetadataSchema.safeParse(message.metadata).data
          ?.source?.channelName,
    )
    .find((name) => name && name !== conversation.channelId);
  const fallback = conversation.channelName;
  const [first] = positioned;
  if (named || !first || !fallback || fallback === conversation.channelId)
    return named;
  // The conversation's stored name belongs to its original audience, which
  // may predate the context window. Only look it up when we need a fallback.
  if (first.position === 1) return fallback;
  const [original] = await conversations.getMessages(conversation.id, {
    range: { start: 1, end: 1 },
  });
  return original && groupOf(original) === groupOf(first.message)
    ? fallback
    : undefined;
}

function sourceMessageIdOf(item: {
  source: FoundActionItem["source"];
}): string | undefined {
  return chatMessageIdOf(item.source);
}

function speakerOf(item: FoundActionItem): {
  actor: Parameters<typeof createActionItem>[1]["actor"];
  actorName: string | undefined;
} {
  const parsed = conversationMessageMetadataSchema.safeParse(
    item.source.metadata,
  );
  const actor = parsed.success ? parsed.data.actor : undefined;
  return {
    actor: actor?.identity ?? UNKNOWN_SPEAKER,
    actorName: actor?.displayName,
  };
}

/** An own card with its owner as a member, for a revision that keeps it. */
type OwnCardWithAssignee = OwnCard & {
  assignee: ActionItemAssigneeMember | undefined;
};

/**
 * The open cards this conversation's pickup made, from messages before
 * `from`, that the board has not touched, newest first: the ones later
 * messages may still change. A card from the range being processed is left
 * out: a run that died after writing it left it unannounced, and it is
 * announced only when its task is found again.
 */
async function ownCards(
  deps: ChannelPickupDeps,
  conversationId: string,
  key: string,
  from: number,
): Promise<OwnCardWithAssignee[]> {
  const prefix = `${flatId(key, "message")}-`;
  // Shown to be changed, each on its own: a new card is what the messages say.
  const entities = await outsidePeerContent(() =>
    deps.entityService.listEntities(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        options: {
          filter: {
            metadata: { conversationId, status: "open" },
            visibilityScope: deps.visibility,
          },
          sortFields: [{ field: "created", direction: "desc" }],
          limit: OWN_CARDS_LIMIT,
        },
      },
      actionItemSchema,
    ),
  );
  return entities
    .filter((entity) => {
      const position = sourcePositionOf(entity.id, prefix);
      return position !== undefined && position < from && !isBoardOwned(entity);
    })
    .map((entity) => {
      const assignee = entity.metadata.assignedTo?.[0];
      return {
        id: entity.id,
        title: actionItemTitle(entity),
        text: actionItemText(entity),
        owner: assignee?.name,
        dueDate: entity.metadata.dueDate,
        assignee: assignee?.id
          ? { name: assignee.name, id: assignee.id }
          : undefined,
      };
    });
}

type NoticeCard = ChannelNotice["cards"][number];

/** What one notice line announces, so a rerun announces it once. */
function announcement(card: NoticeCard): string {
  return `${card.change ?? "added"}:${card.id}:${card.sourceMessageId ?? ""}`;
}

/**
 * Turn a space conversation's unprocessed messages into cards, decisions and,
 * when insights are picked up, insights.
 * The bookmark alone decides what is processed: a run claims the range,
 * writes what it found (idempotently, by source message), and only then
 * moves the bookmark.
 */
export async function pickUpChannel(
  teamDeps: ChannelPickupDeps,
  conversationId: string,
  jobId: string,
): Promise<ChannelPickupResult> {
  const conversation = await teamDeps.conversations.get(conversationId);
  if (!conversation) return { status: "no-conversation" };

  const now = teamDeps.now?.() ?? new Date();
  const count = await teamDeps.conversations.countMessages(conversationId);
  const stored = await teamDeps.bookmarks.get(conversationId);
  const current: ChannelBookmark = stored ?? { processedThrough: 0 };
  if (current.processedThrough >= count) return { status: "up-to-date" };

  const timeout = teamDeps.claimTimeoutMs ?? DEFAULT_CLAIM_TIMEOUT_MS;
  if (current.claim && now.getTime() - Date.parse(current.claim.at) < timeout) {
    return { status: "claimed-elsewhere" };
  }

  // The claim keeps what the bookmark holds, notices still to post included.
  const claim = { through: count, jobId, at: now.toISOString() };
  const claimed: ChannelBookmark = { ...current, claim };
  // A retry can take over the same job. Match the specific claim, not just
  // the job id, without treating concurrent updates to notices as a takeover.
  const ownsClaim = (latest: ChannelBookmark | null): boolean =>
    latest?.claim?.jobId === claim.jobId &&
    latest.claim.at === claim.at &&
    latest.claim.through === claim.through &&
    latest.processedThrough === current.processedThrough;
  const stillClaimed = async (): Promise<boolean> =>
    ownsClaim(await teamDeps.bookmarks.get(conversationId));
  const won = stored
    ? await teamDeps.bookmarks.compareAndSet(conversationId, stored, claimed)
    : await teamDeps.bookmarks.setIfNotExists(conversationId, claimed);
  if (!won) return { status: "claimed-elsewhere" };

  const from = current.processedThrough + 1;
  const contextSize = teamDeps.contextSize ?? DEFAULT_CONTEXT_SIZE;
  const firstRead = Math.max(1, from - contextSize);
  const messages = await teamDeps.conversations.getMessages(conversationId, {
    range: { start: firstRead, end: count },
  });
  // An answer made from a group's own records becomes nobody else's memory.
  const held = groupHeldMessageIds(messages, []);
  // Nor does one made from a copy: a memory is this brain's own to share.
  const read: PositionedMessage[] = messages
    .map((message, index) => ({
      position: firstRead + index,
      message,
      withBrain: isWithBrain(message),
    }))
    .filter(
      ({ message }) => !held.has(message.id) && !isFromSharedCopy(message),
    );
  // One batch is for one audience: up to where the room changed hands.
  const [first] = read.filter(({ position }) => position >= from);
  const groupId = first && groupOf(first.message);
  // Only the transport of a kept Matrix room can stamp this explicit choice.
  const projectOf = (item: PositionedMessage): string | undefined => {
    if (conversation.interfaceType !== "matrix" || item.withBrain)
      return undefined;
    const metadata = conversationMessageMetadataSchema.safeParse(
      item.message.metadata,
    ).data;
    const id = metadata?.["projectPickupId"];
    return metadata?.keptRoom && typeof id === "string" && id.length <= 512
      ? id
      : undefined;
  };
  const projectId = first && projectOf(first);
  // What people said in a room about an entry is read for comments alone;
  // what was said with the brain there goes along with either kind.
  const onlyComments = (item: PositionedMessage): boolean =>
    commentsOnlyFor(item.message) !== undefined;
  const [firstSaid] = read.filter(
    (item) => item.position >= from && !item.withBrain,
  );
  const forComments = firstSaid ? onlyComments(firstSaid) : false;
  const sameUse = (item: PositionedMessage): boolean =>
    item.withBrain === true || onlyComments(item) === forComments;
  const next = read.find(
    (item) =>
      item.position > from &&
      (groupOf(item.message) !== groupId ||
        projectOf(item) !== projectId ||
        !sameUse(item)),
  );
  const through = next ? next.position - 1 : count;
  const group = groupId ? await teamDeps.group(groupId) : undefined;
  const deps: ChannelPickupDeps = groupId
    ? { ...teamDeps, visibility: "restricted" }
    : teamDeps;
  // Nobody is left to keep a deleted group's talk for.
  const positioned =
    groupId && !group
      ? []
      : read.filter(
          (item) =>
            item.position <= through &&
            groupOf(item.message) === groupId &&
            projectOf(item) === projectId &&
            sameUse(item),
        );
  const key = batchKey(conversationId, groupId);
  const context = positioned.filter(({ position }) => position < from);
  const fresh = positioned.filter(({ position }) => position >= from);
  // A record is made only from what the team said.
  const heard = markGuestWords(positioned);
  const heardContext = heard.filter(({ position }) => position < from);
  const heardFresh = heard.filter(({ position }) => position >= from);
  const own = fresh.length
    ? await ownCards(deps, conversationId, key, from)
    : [];
  const { items, updates, withdrawals } =
    fresh.length && !forComments
      ? await deps.extractor.extract({
          context: heardContext,
          fresh: heardFresh,
          members: (await deps.members()).filter(
            ({ id }) => !group || group.userIds.has(id),
          ),
          cards: own,
        })
      : { items: [], updates: [], withdrawals: [] };
  const channelName = await channelNameOf(
    positioned,
    conversation,
    deps.conversations,
  );
  if (!(await stillClaimed())) return { status: "claimed-elsewhere" };
  // The entry a room is about, as its newest message says.
  const about = fresh
    .filter(({ withBrain }) => !withBrain)
    .flatMap(({ message }) => entryOf(message) ?? [])
    .at(-1);
  if (forComments) {
    const said = fresh.filter(({ withBrain }) => !withBrain);
    // Only those who could read all of it.
    const audience = said
      .map(({ message }) => commentsOnlyFor(message) ?? [])
      .reduce((all, some) => all.filter((id) => some.includes(id)));
    const proposals =
      deps.comments && about && audience.length
        ? await proposeComments(deps.comments, {
            conversationId,
            key,
            ...(channelName ? { place: channelName } : {}),
            audience,
            about,
            context,
            fresh,
          })
        : [];
    // Kept only to read what follows: what the next batch no longer reads
    // along is to be taken out of the store.
    const done = read
      .filter(
        (item) => item.position <= through - contextSize && onlyComments(item),
      )
      .flatMap(({ message }) => chatMessageIdOf(message) ?? []);
    const toForget = (latest: ChannelBookmark): string[] =>
      [...new Set([...(latest.forget ?? []), ...done])].slice(-FORGET_KEPT);
    const passed = await updateBookmark(
      deps.bookmarks,
      conversationId,
      (latest) =>
        latest && ownsClaim(latest)
          ? {
              processedThrough: through,
              ...(latest.notices && { notices: latest.notices }),
              ...(latest.rejected && { rejected: latest.rejected }),
              ...(latest.own && { own: latest.own }),
              ...(toForget(latest).length > 0 && { forget: toForget(latest) }),
            }
          : undefined,
    );
    if (!passed) {
      if (await stillClaimed())
        throw new Error("Could not advance channel pickup bookmark.");
      return { status: "claimed-elsewhere" };
    }
    const rest =
      through < count
        ? await pickUpChannel(teamDeps, conversationId, jobId)
        : undefined;
    const later = rest?.status === "processed" ? rest : undefined;
    return {
      ...later,
      status: "processed",
      through: later?.through ?? through,
      created: later?.created ?? [],
      ...(deps.comments && {
        proposals: [...proposals, ...(later?.proposals ?? [])],
      }),
    };
  }
  const project = projectId ? await deps.project?.(projectId) : undefined;
  const origin = {
    kind: "conversation",
    conversationId,
    interfaceType: conversation.interfaceType,
    channelId: conversation.channelId,
    ...(channelName ? { channelName } : {}),
  } as const;
  const rejected = new Set(current.rejected ?? []);
  const named = items.map((item, index) => ({
    item,
    id: flatId(
      key,
      "message",
      String(item.sourcePosition),
      String(
        items
          .slice(0, index)
          .filter((earlier) => earlier.sourcePosition === item.sourcePosition)
          .length + 1,
      ),
    ),
  }));
  const found = named.filter(({ id }) => !rejected.has(id));
  const results = await found.reduce<Promise<string[]>>(
    async (created, { item, id }) => {
      const done = await created;
      const result = await createActionItem(
        {
          entityService: deps.entityService,
          visibility: deps.visibility,
          now: () => now,
        },
        {
          id,
          projected: true,
          ...(project?.types.includes(ACTION_ITEM_ENTITY_TYPE) && {
            membership: { field: project.field, values: [project.value] },
          }),
          title: item.title,
          text: item.text,
          assignee: item.owner?.assignee,
          dueDate: item.dueDate,
          ...speakerOf(item),
          origin,
        },
      );
      return result.status === "created" ? [...done, result.id] : done;
    },
    Promise.resolve([]),
  );

  const owned = new Map(own.map((card) => [card.id, card]));
  const writer = {
    entityService: deps.entityService,
    visibilityScope: deps.visibility,
  };
  const revisedCards = await updates.reduce<Promise<NoticeCard[]>>(
    async (revisedSoFar, update) => {
      const done = await revisedSoFar;
      const card = owned.get(update.cardId);
      if (!card) return done;
      const owner =
        update.owner === "unchanged"
          ? { name: card.owner, assignee: card.assignee }
          : update.owner === "nobody"
            ? { name: undefined, assignee: undefined }
            : update.owner;
      const assignee = owner.assignee;
      const dueDate =
        update.dueDate === "unchanged"
          ? card.dueDate
          : update.dueDate === "none"
            ? undefined
            : update.dueDate;
      const revised = await reviseActionItem(writer, {
        id: card.id,
        title: update.title,
        text: update.text,
        assignee,
        dueDate,
      });
      if (revised.status !== "revised") return done;
      const sourceMessageId = sourceMessageIdOf(update);
      return [
        ...done,
        {
          id: card.id,
          title: update.title,
          ...(owner.name ? { owner: owner.name } : {}),
          ...(dueDate ? { dueDate } : {}),
          ...(sourceMessageId ? { sourceMessageId } : {}),
          change: "updated" as const,
        },
      ];
    },
    Promise.resolve([]),
  );
  const withdrawnCards = await withdrawals.reduce<Promise<NoticeCard[]>>(
    async (withdrawnSoFar, withdrawal) => {
      const done = await withdrawnSoFar;
      const card = owned.get(withdrawal.cardId);
      if (!card) return done;
      const withdrawn = await withdrawActionItem(writer, card.id);
      if (withdrawn.status !== "removed") return done;
      const sourceMessageId = sourceMessageIdOf(withdrawal);
      return [
        ...done,
        {
          id: card.id,
          title: card.title,
          ...(sourceMessageId ? { sourceMessageId } : {}),
          change: "withdrawn" as const,
        },
      ];
    },
    Promise.resolve([]),
  );

  const decided =
    deps.claims && fresh.length
      ? await pickUpClaims(
          {
            ...(project && { project }),
            extractor: deps.claims.extractor,
            insights: deps.claims.insights,
            entityService: deps.entityService,
            visibility: deps.visibility,
          },
          {
            origin: {
              conversationId,
              interfaceType: conversation.interfaceType,
              channelId: conversation.channelId,
              ...(channelName ? { channelName } : {}),
            },
            key,
            context: heardContext,
            fresh: heardFresh,
            rejected,
            own: current.own ?? {},
            stillClaimed,
          },
        )
      : undefined;
  if (decided === null) return { status: "claimed-elsewhere" };
  // Proposed once per message, so a run that dies after this proposes none twice.
  const proposals =
    deps.comments && fresh.length
      ? await proposeComments(deps.comments, {
          conversationId,
          key,
          ...(channelName ? { place: channelName } : {}),
          ...(group ? { audience: [...group.userIds] } : {}),
          ...(about ? { about } : {}),
          context,
          fresh,
        })
      : [];
  const decisionCards = [
    ...(decided?.claims ?? []).map(
      ({ kind, id, title, sourceMessageId }): NoticeCard => ({
        id,
        kind,
        title,
        ...(sourceMessageId ? { sourceMessageId } : {}),
      }),
    ),
    ...(decided?.superseded ?? []).map(
      ({ kind, id, title, sourceMessageId }): NoticeCard => ({
        id,
        kind,
        title,
        ...(sourceMessageId ? { sourceMessageId } : {}),
        change: "superseded",
      }),
    ),
  ];

  // Before the batch counts as done, so a run that died here shares on its
  // next try. Until then only admins can read what it wrote.
  const shares: Array<
    [string, Awaited<ReturnType<NonNullable<typeof group>["share"]>>]
  > = [];
  if (group) {
    if (!(await stillClaimed())) return { status: "claimed-elsewhere" };
    await Promise.all(
      found.map(({ id }) =>
        group.share({ entityType: ACTION_ITEM_ENTITY_TYPE, id }),
      ),
    );
    shares.push(
      ...(await Promise.all(
        (decided?.claims ?? []).map(
          async ({ kind, id }): Promise<(typeof shares)[number]> => [
            id,
            await group.share({ entityType: claimEntityType(kind), id }),
          ],
        ),
      )),
    );
  }
  // What the pickup wrote or rewrote, by the hash it now has. Sharing names
  // the group in the record; one edited before that is no longer its own.
  const shareOf = new Map(shares);
  const written = Object.fromEntries(
    [...(decided?.claims ?? []), ...(decided?.superseded ?? [])].flatMap(
      ({ id, hash }) => {
        if (!hash) return [];
        const share = shareOf.get(id);
        return [[id, share?.replaced === hash ? share.hash : hash]];
      },
    ),
  );

  // Finish only while the claim is still this run's; announce everything
  // the batch did that no earlier notice lists, so a crashed run's is too.
  const finish = (
    latest: ChannelBookmark | null,
  ): ChannelBookmark | undefined => {
    if (!latest || !ownsClaim(latest)) return undefined;
    const notices = latest.notices ?? [];
    const announced = new Set(
      notices.flatMap((notice) => notice.cards.map(announcement)),
    );
    const added = found.map(({ item, id }): NoticeCard => {
      const owner = item.owner?.name;
      const sourceMessageId = sourceMessageIdOf(item);
      return {
        id,
        title: item.title,
        ...(owner ? { owner } : {}),
        ...(item.dueDate ? { dueDate: item.dueDate } : {}),
        ...(sourceMessageId ? { sourceMessageId } : {}),
      };
    });
    const fresh = [
      ...added,
      ...revisedCards,
      ...withdrawnCards,
      ...decisionCards,
    ].filter((card) => !announced.has(announcement(card)));
    const own = Object.fromEntries(
      Object.entries({ ...latest.own, ...written }).slice(-OWN_KEPT),
    );
    const taken = withdrawnCards.map((card) => card.id);
    // A notice holds what one chat message can show; a larger batch is
    // announced in several, keyed "12-17", "12-17-2", ...
    const batch: ChannelNotice[] = Array.from(
      { length: Math.ceil(fresh.length / SPACE_NOTICE_ITEM_LIMIT) },
      (_, index) => ({
        ...(groupId && { forGroup: true, groupId }),
        ...(projectId && !groupId && { projectRoom: true }),
        key: `${from}-${through}${index > 0 ? `-${index + 1}` : ""}`,
        cards: fresh.slice(
          index * SPACE_NOTICE_ITEM_LIMIT,
          (index + 1) * SPACE_NOTICE_ITEM_LIMIT,
        ),
      }),
    );
    return {
      processedThrough: through,
      notices: keptNotices([...notices, ...batch]),
      ...(Object.keys(own).length > 0 ? { own } : {}),
      ...(latest.rejected || taken.length > 0
        ? {
            rejected: [
              ...(latest.rejected ?? []).filter((id) => !taken.includes(id)),
              ...taken,
            ].slice(-REJECTED_KEPT),
          }
        : {}),
    };
  };
  if (!(await updateBookmark(deps.bookmarks, conversationId, finish))) {
    if (await stillClaimed())
      throw new Error("Could not advance channel pickup bookmark.");
    return { status: "claimed-elsewhere" };
  }
  const nextBatch =
    through < count
      ? await pickUpChannel(teamDeps, conversationId, jobId)
      : undefined;
  const later = nextBatch?.status === "processed" ? nextBatch : undefined;
  const createdClaims = (kind: "decision" | "insight"): string[] =>
    (decided?.claims ?? []).flatMap((item) =>
      item.kind === kind && item.hash ? [item.id] : [],
    );
  return {
    status: "processed",
    through: later?.through ?? through,
    created: [...results, ...(later?.created ?? [])],
    ...(deps.claims && {
      decisions: [...createdClaims("decision"), ...(later?.decisions ?? [])],
    }),
    ...(deps.claims?.insights && {
      insights: [...createdClaims("insight"), ...(later?.insights ?? [])],
    }),
    ...(deps.comments && {
      proposals: [...proposals, ...(later?.proposals ?? [])],
    }),
  };
}
