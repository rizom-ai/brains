import {
  internalFullScope,
  permissionToVisibilityScope,
  type InboxActor,
  type InboxItem,
  type InboxItemDetail,
  type InboxSource,
} from "@brains/sdk/internal/service-runtime";
import type { BoardContext } from "./board-context";
import { truncateText } from "@brains/utils/string-utils";
import {
  ACTION_ITEM_ENTITY_TYPE,
  ACTION_ITEM_INBOX_SOURCE,
  actionItemBody,
  actionItemSource,
  actionItemTitle,
} from "@brains/action-items";
import { moveActionItem } from "@brains/action-items";
import { actionItemSchema, type ActionItemStatus } from "@brains/action-items";

/** Inbox actions on a blocked card and the status each moves it to. */
const MOVES: Readonly<Record<string, ActionItemStatus>> = {
  resume: "doing",
  done: "done",
  drop: "dropped",
};

/** The Inbox holds at most this many blockers, newest first. */
const LIST_LIMIT = 100;

/**
 * Blocked action items as Inbox items, so blockers reach the admin's triage
 * and daily digest. Every action goes through the board's move path.
 */
export class ActionItemInboxSource implements InboxSource {
  readonly sourceId: string = ACTION_ITEM_INBOX_SOURCE;
  readonly watchedEntityType: string = ACTION_ITEM_ENTITY_TYPE;
  readonly displayName: string = "Blocked tasks";
  private readonly context: Pick<BoardContext, "entityService">;

  constructor(context: Pick<BoardContext, "entityService">) {
    this.context = context;
  }

  async list(): Promise<InboxItem[]> {
    const blocked = await this.context.entityService.listEntities(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        options: {
          filter: {
            metadata: { status: "blocked" },
            visibilityScope: internalFullScope(
              "action items inbox is admin-only",
            ),
          },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: LIST_LIMIT,
        },
      },
      actionItemSchema,
    );
    return blocked.map((entity) => {
      const summary = [
        ...(entity.metadata.assignedTo ?? []).map((assignee) => assignee.name),
        entity.metadata.dueDate ? `due ${entity.metadata.dueDate}` : "",
        actionItemSource(entity).place ?? "",
      ].filter((segment) => segment.length > 0);
      return {
        id: entity.id,
        title: truncateText(actionItemTitle(entity), 160),
        ...(summary.length > 0 ? { summary: summary.join(" · ") } : {}),
        // A blocked card's last change is, as a rule, its blocking.
        receivedAt: entity.updated,
        urgency: "normal",
        entityRef: { entityType: ACTION_ITEM_ENTITY_TYPE, entityId: entity.id },
        actions: [
          { id: "resume", label: "Resume" },
          { id: "done", label: "Mark done" },
          { id: "drop", label: "Drop", confirm: true },
        ],
      };
    });
  }

  async resolveDetail(
    itemId: string,
    actor: InboxActor,
    signal: AbortSignal,
  ): Promise<InboxItemDetail> {
    signal.throwIfAborted();
    const entity = await this.context.entityService.getEntity(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        id: itemId,
        visibilityScope: permissionToVisibilityScope(actor.permissionLevel),
      },
      actionItemSchema,
    );
    signal.throwIfAborted();
    if (!entity) throw new Error("Task unavailable");
    const text = actionItemBody(entity.content)
      .trimStart()
      .replace(/^#\s+.+\n+/, "")
      .trim();
    return { kind: "plain", text, truncated: false };
  }

  async act(
    itemId: string,
    actionId: string,
    actor: InboxActor,
  ): Promise<void> {
    const to = MOVES[actionId];
    if (!to) throw new Error("Invalid action-items inbox action");
    const result = await moveActionItem(
      {
        entityService: this.context.entityService,
        visibilityScope: permissionToVisibilityScope(actor.permissionLevel),
      },
      { id: itemId, from: "blocked", to },
    );
    if (result.status !== "moved") throw new Error("Task unavailable");
  }
}
