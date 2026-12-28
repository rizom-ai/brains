import { definedFields } from "@brains/utils/strip-undefined";
import {
  actionItemCapturedAt,
  actionItemParts,
  actionItemSource,
  actionItemTitle,
  actionItemRevision,
  actionItemWordsHash,
  formatAge,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import type { BoardCard, OpenCard } from "./board-actions";
import { cardProjects } from "./projects";

/** Still to do or under way, and its due date has passed (UTC days). */
function isOverdue(entity: ActionItemEntity, now: Date): boolean {
  const due = entity.metadata.dueDate;
  const finished =
    entity.metadata.status === "done" || entity.metadata.status === "dropped";
  return !!due && !finished && due < now.toISOString().slice(0, 10);
}

export function toCard(
  entity: ActionItemEntity,
  now: Date,
  field?: string,
): BoardCard {
  const source = actionItemSource(entity);
  return {
    ...(field ? { projects: cardProjects(entity, field) } : {}),
    id: entity.id,
    title: actionItemTitle(entity),
    status: entity.metadata.status,
    assignees: (entity.metadata.assignedTo ?? []).map(
      (assignee) => assignee.name,
    ),
    ...(entity.metadata.dueDate ? { dueDate: entity.metadata.dueDate } : {}),
    overdue: isOverdue(entity, now),
    ...(actionItemParts(entity.content).notes ? { hasNotes: true } : {}),
    age: formatAge(actionItemCapturedAt(entity), now),
    ...(source.place ? { place: source.place } : {}),
    ...(source.link
      ? {
          source: {
            label: source.link.label,
            entityType: source.link.entityType,
            id: source.link.entityId,
          },
        }
      : {}),
  };
}

export function toOpenCard(entity: ActionItemEntity, field?: string): OpenCard {
  const { text, notes } = actionItemParts(entity.content);
  return {
    ...(field ? { projects: cardProjects(entity, field) } : {}),
    id: entity.id,
    revision: actionItemRevision(entity),
    wordsRevision: actionItemWordsHash(entity),
    title: actionItemTitle(entity),
    ...(text.length > 0 && text !== actionItemTitle(entity) ? { text } : {}),
    status: entity.metadata.status,
    assignees: (entity.metadata.assignedTo ?? []).map(
      (assignee) => assignee.name,
    ),
    requesters: (entity.metadata.requestedBy ?? []).flatMap((requester) =>
      requester.name ? [requester.name] : [],
    ),
    ...(entity.metadata.dueDate ? { dueDate: entity.metadata.dueDate } : {}),
    channel: actionItemSource(entity).place ?? "Added by hand",
    ...(notes ? { notes } : {}),
    // A move changes status, not the description. Keep the distinction
    // alongside the live read, never in the author's text or notes.
    ...definedFields({
      statusContext: STATUS_CONTEXT.get(entity.metadata.status),
    }),
    ...cardSource(entity),
  };
}

/** How far a card's own words still hold once it has moved on from them. */
const STATUS_CONTEXT: ReadonlyMap<ActionItemStatus, string> = new Map([
  [
    "doing",
    "Work on this card is under way, so whatever its text or notes say it waits for or lacks may already be settled. Don't report that as a blocker or recommend chasing it. The first move for this card is to ask how the work is going and whether those points are settled.",
  ],
  [
    "done",
    "The named task is complete. Waiting described in its text is historical: don't call it a risk, question it or recommend verifying it. That settles only the named task. Other requirements need separate evidence.",
  ],
]);

/** The entity a card came from, for its open view's links. */
function cardSource(entity: ActionItemEntity): Pick<OpenCard, "source"> {
  const link = actionItemSource(entity).link;
  return link
    ? {
        source: {
          label: link.label,
          entityType: link.entityType,
          id: link.entityId,
        },
      }
    : {};
}
