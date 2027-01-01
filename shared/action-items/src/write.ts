import {
  internalFullScope,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import type { IEntityService } from "@brains/sdk/internal/entity-runtime";
import {
  actorRefKey,
  type ActorRef,
  type EntitySharingTarget,
} from "@brains/contracts";
import { ACTION_ITEM_ENTITY_TYPE } from "./constants";
import {
  actionItemAssigneeHash,
  actionItemBodyHash,
  actionItemWordsHash,
  actionItemNotesHash,
  actionItemParts,
  isActionItemRevision,
  applyMove,
  applyNote,
  applyWords,
  cardOwnership,
  cardOwnershipMachine,
} from "./board";
import { createShortId } from "@brains/utils/id";
import { computeContentHash } from "@brains/utils/hash";
import {
  slugify,
  truncateSlug,
  truncateText,
} from "@brains/utils/string-utils";
import { actionItemAdapter } from "./adapter";
import { updateFrontmatterField } from "@brains/utils/markdown-frontmatter";
import {
  actionItemSchema,
  type ActionItemEntity,
  type ActionItemMetadata,
  type ActionItemSourceRef,
  type ActionItemStatus,
} from "./schema";

interface Membership {
  field: string;
  values: string[];
}

/** Apply the validated grouping change inside the same write as the card. */
function withMembership(markdown: string, membership?: Membership): string {
  if (!membership) return markdown;
  return updateFrontmatterField(
    markdown,
    membership.field,
    membership.values.length ? membership.values : undefined,
  );
}

export interface ActionItemMoveDeps {
  entityService: Pick<IEntityService, "getEntity" | "updateEntity">;
  /** The writer's reach: a card they cannot read is a card they cannot change. */
  visibilityScope: ContentVisibility;
  /** The cards kept for the writer's groups, beside those of their level. */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  now?: () => Date;
}

export interface ActionItemMoveRequest {
  id: string;
  /** The status the mover saw on the card. */
  from: ActionItemStatus;
  to: ActionItemStatus;
}

export type ActionItemMoveResult =
  | { status: "moved"; entity: ActionItemEntity }
  | { status: "conflict"; current: ActionItemStatus }
  | { status: "not-found" };

export interface ActionItemNoteRequest {
  id: string;
  text: string;
  /** The notes shown to the writer, held across retries after a lost reply. */
  notesRevision?: string | undefined;
  /** The writer's name, as it appears on the note. */
  actorName?: string | undefined;
}

export type ActionItemNoteResult =
  | { status: "noted" }
  | { status: "conflict"; current: ActionItemStatus }
  | { status: "not-found" };

type WriteOutcome =
  | { status: "written"; entity: ActionItemEntity }
  | { status: "conflict"; current: ActionItemStatus }
  | { status: "not-found" };

/**
 * The one way the board writes a card: read it, derive the change, and write
 * conditionally on the version read. An unrelated concurrent edit is
 * reapplied once; a change refused by the fresh card is reported.
 */
async function writeActionItem(
  deps: ActionItemMoveDeps,
  id: string,
  change: (
    entity: ActionItemEntity,
    at: string,
  ) => ActionItemEntity | { refused: ActionItemStatus },
  options: { carriesNoReadContent?: true } = {},
): Promise<WriteOutcome> {
  const attempt = async (attemptsLeft: number): Promise<WriteOutcome> => {
    const entity = await deps.entityService.getEntity(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        id,
        visibilityScope: deps.visibilityScope,
        ...(deps.keptTargets && { keptTargets: deps.keptTargets }),
      },
      actionItemSchema,
    );
    if (!entity) return { status: "not-found" };
    const changed = change(entity, (deps.now?.() ?? new Date()).toISOString());
    if ("refused" in changed) {
      return { status: "conflict", current: changed.refused };
    }
    const result = await deps.entityService.updateEntity({
      entity: changed,
      options: { ...options, expectedContentHash: entity.contentHash },
    });
    if (result.skipReason !== "content-conflict") {
      return { status: "written", entity: changed };
    }
    return attemptsLeft > 1
      ? attempt(attemptsLeft - 1)
      : { status: "conflict", current: entity.metadata.status };
  };
  return attempt(2);
}

/** Move a card. A card someone else already moved is reported, never overridden. */
export async function moveActionItem(
  deps: ActionItemMoveDeps,
  request: ActionItemMoveRequest,
): Promise<ActionItemMoveResult> {
  const outcome = await writeActionItem(
    deps,
    request.id,
    (entity) =>
      entity.metadata.status === request.from
        ? applyMove(entity, { from: request.from, to: request.to })
        : { refused: entity.metadata.status },
    { carriesNoReadContent: true },
  );
  return outcome.status === "written"
    ? { status: "moved", entity: outcome.entity }
    : outcome;
}

export interface WithdrawActionItemDeps {
  entityService: Pick<IEntityService, "getEntity" | "deleteEntity">;
  visibilityScope: ContentVisibility;
}

export interface WithdrawActionItemResult {
  status: "removed" | "kept" | "not-found";
}

/**
 * Take back a card its finder wrote. A card the board has touched is kept:
 * the delete holds only while the card is the version read, and a refused
 * delete is decided again from the fresh card.
 */
export async function withdrawActionItem(
  deps: WithdrawActionItemDeps,
  id: string,
  attempts = 2,
): Promise<WithdrawActionItemResult> {
  const entity = await deps.entityService.getEntity(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      id,
      visibilityScope: deps.visibilityScope,
    },
    actionItemSchema,
  );
  if (!entity) return { status: "not-found" };
  if (!cardOwnershipMachine.can(cardOwnership(entity), "withdraw")) {
    return { status: "kept" };
  }
  const deleted = await deps.entityService.deleteEntity({
    entityType: ACTION_ITEM_ENTITY_TYPE,
    id,
    options: { expectedContentHash: entity.contentHash },
  });
  if (deleted) return { status: "removed" };
  return attempts > 1
    ? withdrawActionItem(deps, id, attempts - 1)
    : { status: "kept" };
}

/** Add one dated, named note to a card. */
export async function addActionItemNote(
  deps: ActionItemMoveDeps,
  request: ActionItemNoteRequest,
): Promise<ActionItemNoteResult> {
  const outcome = await writeActionItem(deps, request.id, (entity, at) => {
    if (
      request.notesRevision !== undefined &&
      request.notesRevision !==
        actionItemNotesHash(actionItemParts(entity.content).notes)
    )
      return { refused: entity.metadata.status };
    return applyNote(entity, {
      text: request.text,
      actorName: request.actorName,
      at,
    });
  });
  return outcome.status === "written" ? { status: "noted" } : outcome;
}

export interface ActionItemWordsRequest {
  id: string;
  /**
   * The words the writer read, as `actionItemWordsHash` gives them. For a
   * title alone the version a list gives will do: a list shows the title.
   */
  wordsRevision: string;
  /** Left out, the title stays. */
  title?: string | undefined;
  /** Left out, the text stays; empty, it goes. */
  text?: string | undefined;
}

export interface ActionItemWordsResult {
  status: "reworded" | "conflict" | "not-found";
}

/** Reword a card, unless someone else changed its words since they were read. */
export async function rewordActionItem(
  deps: ActionItemMoveDeps,
  request: ActionItemWordsRequest,
): Promise<ActionItemWordsResult> {
  const { wordsRevision } = request;
  const { status } = await writeActionItem(deps, request.id, (entity) =>
    actionItemWordsHash(entity) === wordsRevision ||
    (request.text === undefined && isActionItemRevision(entity, wordsRevision))
      ? applyWords(entity, request)
      : { refused: entity.metadata.status },
  );
  return { status: status === "written" ? "reworded" : status };
}

/** A brain member a card is assigned to: its name and its actor key. */
export interface ActionItemAssigneeMember {
  name: string;
  /** `user:<id>`, the key the brain's actors use. */
  id: string;
}

/** Change only the fields agreed on, never reapplying them to a newer card. */
export async function updateActionItemPlan(
  deps: ActionItemMoveDeps,
  request: {
    id: string;
    revision: string;
    membership?: Membership | undefined;
    planning?: { commitment: boolean; dependsOn: string[]; milestone: string };
    assignee?: ActionItemAssigneeMember | undefined;
    dueDate?: string | undefined;
    /** The columns it goes from and to along with the rest. */
    move?: { from: ActionItemStatus; to: ActionItemStatus } | undefined;
  },
): Promise<WriteOutcome> {
  return writeActionItem(deps, request.id, (entity) => {
    if (
      !isActionItemRevision(entity, request.revision) ||
      entity.metadata.status === "dropped" ||
      (request.move && entity.metadata.status !== request.move.from)
    ) {
      return { refused: entity.metadata.status };
    }
    // Older projected cards only recorded their original body. Remember their
    // original plan too, so the finder cannot undo an owner or date edit.
    const original = entity.metadata;
    const metadata = {
      ...original,
      ...(original.projectedBodyHash &&
      original.projectedAssigneeHash === undefined
        ? {
            projectedAssigneeHash: actionItemAssigneeHash(original.assignedTo),
            ...(original.dueDate ? { projectedDueDate: original.dueDate } : {}),
          }
        : {}),
      ...(request.assignee
        ? {
            assignedTo: [request.assignee],
            ...(original.commitment &&
            original.assignedTo?.[0]?.id !== request.assignee.id
              ? { commitment: false }
              : {}),
          }
        : {}),
      ...(request.planning
        ? {
            ...request.planning,
            milestone: request.planning.milestone || undefined,
          }
        : {}),
      ...(request.dueDate ? { dueDate: request.dueDate } : {}),
      ...(request.move ? { status: request.move.to } : {}),
    };
    const content = withMembership(
      actionItemAdapter.toMarkdown({ ...entity, metadata }),
      request.membership,
    );
    return {
      ...entity,
      metadata,
      content,
      contentHash: computeContentHash(content),
    };
  });
}

export interface TrackInboxItemDeps {
  entityService: Pick<IEntityService, "getEntity" | "createEntity">;
  /** The visibility the brain gives action items. */
  visibility: ContentVisibility;
  now?: () => Date;
}

export interface TrackInboxItemRequest {
  membership?: Membership | undefined;
  sourceRef: ActionItemSourceRef;
  title: string;
  text: string;
  /** The member who should do it. */
  assignee?: ActionItemAssigneeMember | undefined;
  actor: ActorRef;
  actorName?: string | undefined;
}

export type TrackInboxItemResult =
  { status: "tracked"; id: string } | { status: "already-tracked"; id: string };

/**
 * Parts joined into one id without colons: directory sync stores a colon in
 * an id as a folder, and each card is one flat file.
 */
export function flatId(...parts: string[]): string {
  return parts.join("-").replaceAll(":", "-");
}

/** The card an Inbox item becomes; one per item. */
export function inboxCardId(sourceRef: ActionItemSourceRef): string {
  return flatId("inbox", sourceRef.sourceId, sourceRef.entityId);
}

/** A hand-added card's id: its title as a slug and a short unique suffix. */
export function boardCardId(
  title: string,
  suffix: string = createShortId(),
): string {
  return `${truncateSlug(slugify(title), 60) || "card"}-${suffix}`;
}

/** Turn an Inbox item into an open card that points back at its source; once per item. */
export async function trackInboxItem(
  deps: TrackInboxItemDeps,
  request: TrackInboxItemRequest,
): Promise<TrackInboxItemResult> {
  const { sourceRef, ...card } = request;
  const result = await createActionItem(deps, {
    ...card,
    id: inboxCardId(sourceRef),
    origin: { kind: "inbox", sourceRef },
  });
  return result.status === "created"
    ? { status: "tracked", id: result.id }
    : { status: "already-tracked", id: result.id };
}

/**
 * Where a card comes from: added on the board by hand, tracked from an Inbox
 * item, or asked for or found in a conversation, which it then names.
 */
export type CreateActionItemOrigin =
  | { kind: "board"; sourceRef?: ActionItemSourceRef }
  | { kind: "inbox"; sourceRef: ActionItemSourceRef }
  | {
      kind: "conversation";
      conversationId: string;
      interfaceType: string;
      channelId: string;
      channelName?: string | undefined;
    };

export interface CreateActionItemRequest {
  membership?: Membership | undefined;
  title: string;
  text: string;
  /** The member who should do it. */
  assignee?: ActionItemAssigneeMember | undefined;
  /** When it is due (YYYY-MM-DD), when someone named a date. */
  dueDate?: string | undefined;
  actor: ActorRef;
  actorName?: string | undefined;
  origin: CreateActionItemOrigin;
  /** A card found in a conversation keeps the id it was found by. */
  id?: string | undefined;
  /**
   * Written by the channel pickup, which may still revise it: its body hash
   * is stored, so any later edit makes it the board's.
   */
  projected?: boolean | undefined;
}

export interface CreateActionItemResult {
  /** "exists" when a card with the requested id is already there. */
  status: "created" | "exists";
  id: string;
}

function originMetadata(
  origin: CreateActionItemOrigin,
): Pick<
  ActionItemMetadata,
  | "origin"
  | "conversationId"
  | "interfaceType"
  | "channelId"
  | "channelName"
  | "sourceRef"
> {
  if (origin.kind === "board")
    return {
      origin: "board",
      ...(origin.sourceRef ? { sourceRef: origin.sourceRef } : {}),
    };
  if (origin.kind === "inbox") {
    return { origin: "inbox", sourceRef: origin.sourceRef };
  }
  return {
    origin: "conversation",
    conversationId: origin.conversationId,
    interfaceType: origin.interfaceType,
    channelId: origin.channelId,
    ...(origin.channelName ? { channelName: origin.channelName } : {}),
  };
}

/** A card's heading, and its words: its text, or its title before any cut. */
function wording(request: { title: string; text: string }): {
  title: string;
  text: string;
} {
  const whole = request.title.replace(/\s+/g, " ").trim();
  return {
    title: truncateText(whole, 80),
    text: request.text.trim() || whole,
  };
}

/** Add an open card someone asked for, naming who asked and where. */
export async function createActionItem(
  deps: Omit<TrackInboxItemDeps, "entityService"> & {
    entityService: Pick<IEntityService, "createEntity" | "getEntity">;
  },
  request: CreateActionItemRequest,
): Promise<CreateActionItemResult> {
  const { title, text } = wording(request);
  const id = request.id ?? boardCardId(title);
  if (
    request.id !== undefined &&
    (await deps.entityService.getEntity({
      entityType: ACTION_ITEM_ENTITY_TYPE,
      id,
      visibilityScope: internalFullScope("action item id collision check"),
    }))
  ) {
    return { status: "exists", id };
  }
  const assignee = request.assignee;
  const metadata: ActionItemMetadata = {
    ...originMetadata(request.origin),
    capturedAt: (deps.now?.() ?? new Date()).toISOString(),
    status: "open",
    ...(assignee
      ? { assignedTo: [{ name: assignee.name, id: assignee.id }] }
      : {}),
    ...(request.dueDate ? { dueDate: request.dueDate } : {}),
    requestedBy: [
      {
        ...(request.actorName ? { name: request.actorName } : {}),
        id: actorRefKey(request.actor),
      },
    ],
  };
  const card = request.projected
    ? foundCard(title, text, metadata)
    : {
        content: actionItemAdapter.composeContent(
          `Action item: ${title}`,
          text,
          metadata,
        ),
        metadata,
      };
  await deps.entityService.createEntity({
    entity: {
      id,
      entityType: ACTION_ITEM_ENTITY_TYPE,
      visibility: deps.visibility,
      ...card,
      content: withMembership(card.content, request.membership),
    },
    options: {
      eventContext: { actor: request.actor },
      ...(request.projected && { bodyWrittenBy: "brain" }),
    },
  });
  return { status: "created", id };
}

/**
 * A card as its finder writes it, with the hashes of its body and owner, so
 * a later change by anyone else gives it to the board.
 */
function foundCard(
  title: string,
  text: string,
  metadata: ActionItemMetadata,
): { content: string; metadata: ActionItemMetadata } {
  const heading = `Action item: ${title}`;
  const {
    projectedBodyHash: _body,
    projectedAssigneeHash: _owner,
    projectedDueDate: _due,
    ...rest
  } = metadata;
  const stored: ActionItemMetadata = {
    ...rest,
    projectedBodyHash: actionItemBodyHash(
      actionItemAdapter.composeContent(heading, text, rest),
    ),
    projectedAssigneeHash: actionItemAssigneeHash(rest.assignedTo),
    ...(rest.dueDate ? { projectedDueDate: rest.dueDate } : {}),
  };
  return {
    content: actionItemAdapter.composeContent(heading, text, stored),
    metadata: stored,
  };
}

export interface ReviseActionItemDeps {
  entityService: Pick<IEntityService, "getEntity" | "updateEntity">;
  visibilityScope: ContentVisibility;
}

export interface ReviseActionItemRequest {
  id: string;
  title: string;
  text: string;
  /** The owner now; none takes the card's owner away. */
  assignee: ActionItemAssigneeMember | undefined;
  /** The due date now; none takes the card's due date away. */
  dueDate: string | undefined;
}

export interface ReviseActionItemResult {
  status: "revised" | "unchanged" | "kept" | "not-found";
}

/**
 * Rewrite a card its finder wrote, when later messages change it. A card the
 * board has touched is kept: the write holds only while the card is the
 * version read, and a refused write is decided again from the fresh card.
 */
export async function reviseActionItem(
  deps: ReviseActionItemDeps,
  request: ReviseActionItemRequest,
  attempts = 2,
): Promise<ReviseActionItemResult> {
  const entity = await deps.entityService.getEntity(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      id: request.id,
      visibilityScope: deps.visibilityScope,
    },
    actionItemSchema,
  );
  if (!entity) return { status: "not-found" };
  if (!cardOwnershipMachine.can(cardOwnership(entity), "revise")) {
    return { status: "kept" };
  }
  const {
    assignedTo: _assignedTo,
    dueDate: _dueDate,
    ...unassigned
  } = entity.metadata;
  const { title, text } = wording(request);
  const revised = foundCard(title, text, {
    ...unassigned,
    ...(request.dueDate ? { dueDate: request.dueDate } : {}),
    ...(request.assignee
      ? {
          assignedTo: [
            { name: request.assignee.name, id: request.assignee.id },
          ],
        }
      : {}),
  });
  if (
    revised.metadata.projectedBodyHash === actionItemBodyHash(entity.content) &&
    revised.metadata.projectedAssigneeHash ===
      actionItemAssigneeHash(entity.metadata.assignedTo) &&
    revised.metadata.dueDate === entity.metadata.dueDate
  ) {
    return { status: "unchanged" };
  }
  const result = await deps.entityService.updateEntity({
    entity: { ...entity, ...revised },
    options: {
      expectedContentHash: entity.contentHash,
      bodyWrittenBy: "brain",
    },
  });
  if (result.skipReason !== "content-conflict") return { status: "revised" };
  return attempts > 1
    ? reviseActionItem(deps, request, attempts - 1)
    : { status: "kept" };
}
