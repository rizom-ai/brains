import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import { dateWithWeekday } from "@brains/utils/date";
import { truncateText } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  actionItemStatusSchema,
  actionItemRevision,
  actionItemTitle,
  isActionItemRevision,
  addActionItemNote,
  moveActionItem,
  rewordActionItem,
  updateActionItemPlan,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import type { CardView } from "./board-context";
import { cardProjects, projectChange } from "./projects";
import {
  ACTION_ITEM_LIFECYCLE,
  statusLabel,
  type noteInput,
  type rewordInput,
  type updateInput,
} from "./board-actions";
import { NOT_A_MEMBER, type BoardScope, type MoveOutcome } from "./board-scope";

/** The move that brings a card to a column; none when it is there already. */
function moveOf(
  { metadata: { status: from } }: ActionItemEntity,
  to: ActionItemStatus | undefined,
): { from: ActionItemStatus; to: ActionItemStatus } | undefined {
  if (to === undefined || to === from) return undefined;
  const leads = ACTION_ITEM_LIFECYCLE.steps.some(
    (step) => step.to === to && step.from.includes(from),
  );
  if (!leads)
    throw new SdkError("invalid_input", {
      publicMessage: `A task can't go from ${statusLabel(from)} to ${statusLabel(to)}.`,
    });
  return { from, to };
}

/** What the Board does to a card it already has. */
export interface CardChanges {
  /** Takes a declared step; the shell has checked the card's state allows it. */
  step(
    caller: OperatorCaller | null,
    action: string,
    input: { entityId: string; from?: ActionItemStatus | undefined },
  ): Promise<MoveOutcome>;
  prepareUpdate(
    caller: OperatorCaller | null,
    input: z.output<typeof updateInput>,
  ): Promise<{ summary: string; revision: string }>;
  update(
    caller: OperatorCaller | null,
    input: z.output<typeof updateInput>,
  ): Promise<MoveOutcome>;
  note(
    caller: OperatorCaller | null,
    input: z.output<typeof noteInput>,
  ): Promise<MoveOutcome>;
  /** Changes a card's title or text, unless someone else did meanwhile. */
  reword(
    caller: OperatorCaller | null,
    input: z.output<typeof rewordInput>,
  ): Promise<MoveOutcome>;
}

/** `cards` says which cards a caller changes. */
export function cardChanges(
  { context, now, definition, assigneeFor }: BoardScope,
  cards: (caller: OperatorCaller) => Promise<CardView>,
): CardChanges {
  const membershipFor = async (
    card: ActionItemEntity,
    input: z.output<typeof updateInput>,
  ): Promise<ReturnType<typeof projectChange> | undefined> => {
    if (!input.project && !input.previousProject) return undefined;
    const grouping = await definition();
    const current = grouping ? cardProjects(card, grouping.field, true) : [];
    const change = projectChange(grouping, current, input);
    if (
      current.length === change.values.length &&
      current.every((value) => change.values.includes(value))
    )
      throw new SdkError("invalid_input", {
        publicMessage: "No project change requested.",
      });
    return change;
  };

  const move = async (
    caller: OperatorCaller,
    request: { id: string; from: ActionItemStatus; to: ActionItemStatus },
  ): Promise<MoveOutcome> => {
    const result = await moveActionItem(
      {
        entityService: context.entityService,
        ...(await cards(caller)),
        now,
      },
      request,
    );
    // Outcomes travel as the action result: the host redacts thrown errors.
    switch (result.status) {
      case "moved":
        return {};
      case "not-found":
        return { status: "This task is no longer here." };
      case "conflict":
        return {
          status: `This task is now ${statusLabel(result.current)}; your move was not applied.`,
        };
    }
  };

  return {
    async step(caller, actionName, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Moving a task requires a signed-in member");
      const to = actionItemStatusSchema.safeParse(
        ACTION_ITEM_LIFECYCLE.steps.find(
          (declared) => declared.action === actionName,
        )?.to,
      );
      if (!to.success) throw new Error(`The board has no step "${actionName}"`);
      // From Studio and the agent the card's column is whatever it is now.
      const from =
        input.from ??
        (
          await context.entityService.getEntity(
            {
              entityType: ACTION_ITEM_ENTITY_TYPE,
              id: input.entityId,
              ...(await cards(caller)),
            },
            actionItemSchema,
          )
        )?.metadata.status;
      if (!from) return { status: "This task is no longer here." };
      return move(caller, { id: input.entityId, from, to: to.data });
    },
    async prepareUpdate(
      caller,
      input,
    ): Promise<{ summary: string; revision: string }> {
      if (!caller) throw new Error("Editing requires a signed-in member");
      const card = await context.entityService.getEntity(
        {
          entityType: ACTION_ITEM_ENTITY_TYPE,
          id: input.id,
          ...(await cards(caller)),
        },
        actionItemSchema,
      );
      if (!card || card.metadata.status === "dropped") {
        throw new SdkError("not_found", {
          publicMessage: "This task is no longer here.",
        });
      }
      if (!isActionItemRevision(card, input.revision)) {
        throw new SdkError("conflict", {
          publicMessage: "The task changed. Open it again before editing.",
        });
      }
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false)
        throw new SdkError("invalid_input", { publicMessage: NOT_A_MEMBER });
      const owners = card.metadata.assignedTo ?? [];
      const previous = truncateText(
        owners.map(({ name }) => name).join(", ") || "unassigned",
        30,
      );
      const ownerChanges =
        assignee && (owners.length !== 1 || owners[0]?.id !== assignee.id);
      const dateChanges =
        input.dueDate !== card.metadata.dueDate && input.dueDate;
      const membership = await membershipFor(card, input);
      const move = moveOf(card, input.status);
      if (!ownerChanges && !dateChanges && !membership && !move)
        throw new SdkError("invalid_input", {
          publicMessage:
            "No change to the owner, deadline or column was requested.",
        });
      const owner = ownerChanges
        ? `${previous} → ${truncateText(assignee.name, 40)}`
        : `${previous} (unchanged)`;
      const due = dateWithWeekday(card.metadata.dueDate ?? "none");
      const date = dateChanges
        ? `${due} → ${dateWithWeekday(dateChanges)}`
        : `${due} (unchanged)`;
      return {
        summary: `${truncateText(actionItemTitle(card), 60)} — ${move ? `${statusLabel(move.from)} → ${statusLabel(move.to)}; ` : ""}owner: ${owner}; due: ${date}${membership ? `; project: ${input.previousProject ?? "none"} → ${input.project ?? "remove"}` : ""}`,
        revision: JSON.stringify([
          membership,
          actionItemRevision(card),
          card.visibility,
          assignee?.name,
        ]),
      };
    },
    async update(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Editing requires a signed-in member");
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false)
        throw new SdkError("invalid_input", { publicMessage: NOT_A_MEMBER });
      const card = await context.entityService.getEntity(
        {
          entityType: ACTION_ITEM_ENTITY_TYPE,
          id: input.id,
          ...(await cards(caller)),
        },
        actionItemSchema,
      );
      if (!card || !isActionItemRevision(card, input.revision))
        throw new SdkError("conflict", {
          publicMessage: "The task changed. Open it again before editing.",
        });
      const result = await updateActionItemPlan(
        {
          entityService: context.entityService,
          ...(await cards(caller)),
        },
        {
          id: input.id,
          revision: input.revision,
          membership: await membershipFor(card, input),
          dueDate: input.dueDate,
          assignee,
          move: moveOf(card, input.status),
        },
      );
      if (result.status !== "written")
        throw new SdkError("conflict", {
          publicMessage:
            "The task changed or is no longer available. Nothing was updated.",
        });
      return {};
    },
    async note(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Adding a note requires a signed-in member");
      const result = await addActionItemNote(
        {
          entityService: context.entityService,
          ...(await cards(caller)),
          now,
        },
        {
          id: input.id,
          text: input.text,
          notesRevision: input.notesRevision,
          actorName: caller.actor.displayName,
        },
      );
      return result.status === "noted"
        ? {}
        : {
            status:
              result.status === "not-found"
                ? "This task is no longer here."
                : "The task changed. Check Notes to see whether your note is already there before adding it again.",
          };
    },
    async reword(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Editing requires a signed-in member");
      const { status } = await rewordActionItem(
        { entityService: context.entityService, ...(await cards(caller)), now },
        input,
      );
      if (status === "not-found")
        throw new SdkError("not_found", {
          publicMessage: "This task is no longer here.",
        });
      if (status === "conflict")
        throw new SdkError("conflict", {
          publicMessage:
            "Someone else changed this text since you opened it, so it was not saved. Keep a copy of yours, then press Cancel to see theirs.",
        });
      return {};
    },
  };
}
