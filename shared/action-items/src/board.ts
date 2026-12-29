import { computeContentHash, digestJson } from "@brains/utils/hash";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { ENTITY_SYSTEM_FIELDS } from "@brains/sdk/internal/entity-runtime";
import {
  generateMarkdown,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { CONVERSATION_SUMMARY_ENTITY_TYPE } from "./constants";
import { channelLabel } from "./format";
import { ACTION_ITEM_NEXT_FORM_FIELDS, bodyAbovePeople } from "./stored-form";
import {
  ACTION_ITEM_RETIRED_FIELDS,
  ACTION_ITEM_TRANSLATED_FIELDS,
} from "./stored-shape";
import {
  actionItemMetadataSchema,
  actionItemOrigin,
  type ActionItemAssignee,
  type ActionItemEntity,
  type ActionItemStatus,
} from "./schema";

/**
 * Frontmatter keys the action-item schema owns, in either stored form; any
 * other key is an extension such as a grouping.
 */
const OWNED_FIELDS: ReadonlySet<string> = new Set([
  ...Object.keys(actionItemMetadataSchema.shape),
  ...ACTION_ITEM_NEXT_FORM_FIELDS,
]);
const RETIRED_FIELDS: ReadonlySet<string> = new Set([
  ...ACTION_ITEM_RETIRED_FIELDS,
  ...ACTION_ITEM_TRANSLATED_FIELDS,
]);
/** Keys the entity service writes on every card, such as its visibility. */
const SYSTEM_FIELDS: ReadonlySet<string> = new Set(ENTITY_SYSTEM_FIELDS);

/** A card's status moved underneath the person moving it. */
export class StaleActionItemStatusError extends Error {
  public readonly current: ActionItemStatus;
  public readonly expected: ActionItemStatus;

  constructor(current: ActionItemStatus, expected: ActionItemStatus) {
    super(`Action item is ${current}, not ${expected}`);
    this.name = "StaleActionItemStatusError";
    this.current = current;
    this.expected = expected;
  }
}

export interface ActionItemMove {
  /** The status the person saw on the card. */
  from: ActionItemStatus;
  to: ActionItemStatus;
}

function frontmatterFields(content: string): Record<string, unknown> {
  const { data } = readMarkdownFrontmatter(content);
  return typeof data === "object" && data !== null
    ? Object.fromEntries(Object.entries(data))
    : {};
}

/**
 * The frontmatter a write produces: the owned fields from parsed metadata,
 * in their current shape, then every extension (a grouping) as stored.
 * Retired fields are not written back.
 */
export function actionItemFrontmatter(
  entity: Pick<ActionItemEntity, "content" | "metadata">,
): Record<string, unknown> {
  const owned = Object.entries(entity.metadata).filter(
    ([, value]) => value !== undefined,
  );
  const extensions = Object.entries(frontmatterFields(entity.content)).filter(
    ([key]) => !OWNED_FIELDS.has(key) && !RETIRED_FIELDS.has(key),
  );
  return Object.fromEntries([...owned, ...extensions]);
}

/**
 * The markdown body after the frontmatter, untrimmed, above the People
 * section a card in the next stored form closes with: the same body in
 * either form.
 */
export function actionItemBody(content: string): string {
  return bodyAbovePeople(readMarkdownFrontmatter(content).content);
}

/**
 * A card's own text and its Notes section: the body under its heading and
 * above its People section, as the Board shows it and a reader reads it.
 */
export function actionItemParts(content: string): {
  text: string;
  notes?: string;
} {
  const body = actionItemBody(content)
    .trimStart()
    .replace(/^#\s+.+\n+/, "");
  const [text = "", notes] = body.split(/^## Notes\s*$/m);
  const trimmedNotes = notes?.trim();
  return {
    text: text.trim(),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
}

export function actionItemBodyHash(content: string): string {
  return computeContentHash(actionItemBody(content));
}

/** Who a card is assigned to, as a hash of their ids in any order. */
export function actionItemAssigneeHash(
  assignedTo: readonly Pick<ActionItemAssignee, "id">[] | undefined,
): string {
  return computeContentHash(
    JSON.stringify((assignedTo ?? []).map((assignee) => assignee.id).sort()),
  );
}

/**
 * Once anything but the projector has written an item it belongs to the board,
 * and re-projection must neither delete nor overwrite it. Read from stored
 * content alone, so the answer survives export and import.
 */
export function isBoardOwned(entity: ActionItemEntity): boolean {
  if (entity.metadata.status !== "open") return true;
  const fields = Object.keys(frontmatterFields(entity.content));
  if (
    fields.some(
      (field) =>
        !OWNED_FIELDS.has(field) &&
        !RETIRED_FIELDS.has(field) &&
        !SYSTEM_FIELDS.has(field),
    )
  )
    return true;
  const assignees = entity.metadata.projectedAssigneeHash;
  if (
    assignees !== undefined &&
    (actionItemAssigneeHash(entity.metadata.assignedTo) !== assignees ||
      entity.metadata.dueDate !== entity.metadata.projectedDueDate)
  )
    return true;
  const projected = entity.metadata.projectedBodyHash;
  return (
    projected !== undefined && actionItemBodyHash(entity.content) !== projected
  );
}

/** Whose a card a finder wrote is, until the finder withdraws it. */
export type CardOwnership = "finder" | "board" | "withdrawn";

export const cardOwnershipMachine: StateMachine<
  CardOwnership,
  "revise" | "withdraw" | "touch"
> = defineStateMachine({
  name: "found card",
  initial: ["finder"],
  states: ["finder", "board", "withdrawn"],
  steps: {
    revise: { from: ["finder"], to: "finder" },
    withdraw: { from: ["finder"], to: "withdrawn" },
    /** Anyone but the finder changed it; it never goes back. */
    touch: { from: ["finder", "board"], to: "board" },
  },
});

/** Whose a stored card is. */
export function cardOwnership(entity: ActionItemEntity): CardOwnership {
  return isBoardOwned(entity) ? "board" : "finder";
}

/** Set status; the body and every other field stay as stored. */
export function applyMove(
  entity: ActionItemEntity,
  move: ActionItemMove,
): ActionItemEntity {
  const current = entity.metadata.status;
  if (current !== move.from) {
    throw new StaleActionItemStatusError(current, move.from);
  }
  if (move.to === move.from) {
    throw new Error(`Action item is already ${move.to}`);
  }
  const content = generateMarkdown(
    { ...actionItemFrontmatter(entity), status: move.to },
    actionItemBody(entity.content),
  );
  return {
    ...entity,
    content,
    contentHash: computeContentHash(content),
    metadata: { ...entity.metadata, status: move.to },
  };
}

/** The card title: the item heading without its `Action item:` prefix. */
export function actionItemTitle(entity: ActionItemEntity): string {
  const heading = entity.content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = heading?.replace(/^Action item:\s*/, "");
  return title !== undefined && title.length > 0 ? title : entity.id;
}

/** A card's text: its body under the heading, notes included. */
export function actionItemText(entity: ActionItemEntity): string {
  return actionItemBody(entity.content)
    .replace(/^#[^\n]*\n/, "")
    .trim();
}

/** As much of a hash as a model copies without a slip. */
const REVISION_LENGTH = 16;

/**
 * The version of a card, as whoever changes it names it: all of it but its
 * column, so a move meanwhile does not outdate a change that was proposed. A
 * new note does: it can be a reason to think again.
 */
export function actionItemRevision(entity: ActionItemEntity): string {
  const { status: _status, ...fields } = actionItemFrontmatter(entity);
  return digestJson([
    fields,
    entity.visibility,
    actionItemBody(entity.content).trim(),
  ]).slice(0, REVISION_LENGTH);
}

/** Whether a card is still what a change names, moved or not; in full, not moved. */
export function isActionItemRevision(
  entity: ActionItemEntity,
  revision: string,
): boolean {
  return (
    revision === actionItemRevision(entity) || revision === entity.contentHash
  );
}

/**
 * A card's title and own text, as a hash: what a rewording is written
 * against, so a move or a note meanwhile is no clash and other words are.
 */
export function actionItemWordsHash(entity: ActionItemEntity): string {
  return computeContentHash(
    JSON.stringify([
      actionItemTitle(entity),
      actionItemParts(entity.content).text,
    ]),
  ).slice(0, REVISION_LENGTH);
}

/** Give a card another title or text; its notes, people and fields stay. */
export function applyWords(
  entity: ActionItemEntity,
  words: { title?: string | undefined; text?: string | undefined },
): ActionItemEntity {
  const before = {
    title: actionItemTitle(entity),
    ...actionItemParts(entity.content),
  };
  const asked = words.title?.replace(/\s+/g, " ").trim();
  const title = asked !== undefined && asked.length > 0 ? asked : before.title;
  // A card that says no more than its title still does under the new one.
  const text =
    words.text?.trim() ?? (before.text === before.title ? title : before.text);
  const content = generateMarkdown(
    actionItemFrontmatter(entity),
    [
      `# Action item: ${title}`,
      ...(text ? [text] : []),
      ...(before.notes ? [`## Notes\n\n${before.notes}`] : []),
    ].join("\n\n") + "\n",
  );
  return { ...entity, content, contentHash: computeContentHash(content) };
}

/** Append against the notes alone: moving or renaming a card is unrelated. */
export function actionItemNotesHash(notes: string | undefined): string {
  return computeContentHash(notes ?? "");
}

export interface ActionItemNote {
  text: string;
  /** The writer's name as the signed-in surface knows it. */
  actorName?: string | undefined;
  at: string;
}

/**
 * Append one dated, named line under the body's Notes section, creating the
 * section once. Earlier body text and every frontmatter field stay as stored.
 */
export function applyNote(
  entity: ActionItemEntity,
  note: ActionItemNote,
): ActionItemEntity {
  const text = note.text.replace(/\s+/g, " ").trim();
  if (text.length === 0) throw new Error("A note needs text");
  const line = `- ${note.at.slice(0, 10)} · ${note.actorName ?? "A team member"} — ${text}\n`;
  const body = actionItemBody(entity.content);
  const ended = body.endsWith("\n") ? body : `${body}\n`;
  const next = /^## Notes$/m.test(body)
    ? `${ended}${line}`
    : `${ended}\n## Notes\n\n${line}`;
  const content = generateMarkdown(actionItemFrontmatter(entity), next);
  return { ...entity, content, contentHash: computeContentHash(content) };
}

/** When an item was captured: its conversation's end, or when it was tracked. */
export function actionItemCapturedAt(entity: ActionItemEntity): string {
  return actionItemOrigin(entity.metadata).capturedAt;
}

export interface ActionItemSource {
  /** Where the item came from, in a word: its channel or the Inbox. None when added by hand. */
  place?: string;
  /** The entity it came from, if any. */
  link?: { label: string; entityType: string; entityId: string };
}

export function actionItemSource(entity: ActionItemEntity): ActionItemSource {
  const origin = actionItemOrigin(entity.metadata);
  if (origin.kind === "board") {
    if (origin.sourceRef?.entityType === "decision")
      return {
        place: "Decision",
        link: {
          label: "Open source decision",
          entityType: "decision",
          entityId: origin.sourceRef.entityId,
        },
      };
    return origin.sourceRef?.entityType === "note"
      ? {
          place: "Note",
          link: {
            label: "Open source note",
            entityType: "note",
            entityId: origin.sourceRef.entityId,
          },
        }
      : {};
  }
  return origin.kind === "conversation"
    ? {
        place: channelLabel(origin.channelName, origin.channelId),
        link: {
          label: "Conversation summary",
          entityType: CONVERSATION_SUMMARY_ENTITY_TYPE,
          // A conversation's summary has the conversation's id.
          entityId: origin.conversationId,
        },
      }
    : {
        place: "Inbox",
        link: {
          label: "Inbox source",
          entityType: origin.sourceRef.entityType,
          entityId: origin.sourceRef.entityId,
        },
      };
}
