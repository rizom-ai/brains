import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { dateWithWeekday } from "@brains/utils/date";
import { truncateText } from "@brains/utils/string-utils";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
} from "@brains/sdk/internal/service-runtime";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  ACTION_ITEM_INBOX_SOURCE,
  createActionItem,
  trackInboxItem,
} from "@brains/action-items";
import { projectChange } from "./projects";
import type { createInput, trackInput } from "./board-actions";
import { NOT_A_MEMBER, type BoardScope, type MoveOutcome } from "./board-scope";

/** How the Board gets a card: added by hand, or tracked from the Inbox. */
export interface NewCards {
  prepareTrack(
    caller: OperatorCaller | null,
    input: z.output<typeof trackInput>,
  ): Promise<{ summary: string; revision: string }>;
  prepareCard(
    caller: OperatorCaller | null,
    input: z.output<typeof createInput>,
    inProject: boolean,
  ): Promise<{ summary: string; revision: string; confirmInChat: boolean }>;
  track(
    caller: OperatorCaller | null,
    input: z.output<typeof trackInput>,
  ): Promise<MoveOutcome>;
  create(
    caller: OperatorCaller | null,
    input: z.output<typeof createInput>,
  ): Promise<MoveOutcome>;
}

export function newCards({
  context,
  deps,
  now,
  definition,
  assigneeFor,
}: BoardScope): NewCards {
  const inherited = async (
    caller: OperatorCaller | null,
    input: z.output<typeof trackInput>,
  ): Promise<ReturnType<typeof projectChange> | undefined> => {
    if (!caller) throw new SdkError("unauthenticated");
    const grouping = await definition();
    if (!grouping?.types.includes(input.entityType)) return undefined;
    // As stored: most types read back their body alone, which holds no
    // header, and whose own text is never read as one.
    const source = await context.entityService.getEntity({
      entityType: input.entityType,
      id: input.entityId,
      visibilityScope: permissionToVisibilityScope(caller.permission),
      source: true,
    });
    if (!source || !isVisibleWithinScope(source.visibility, deps.visibility))
      throw new SdkError("invalid_input", {
        publicMessage: "This source is unavailable for the task audience.",
      });
    const values = parseMarkdown(source.content).frontmatter[grouping.field];
    if (values === undefined) return undefined;
    if (
      !Array.isArray(values) ||
      !values.every(
        (value: unknown) =>
          typeof value === "string" &&
          value.trim().length > 0 &&
          (!grouping.values || grouping.values.includes(value)),
      ) ||
      (grouping.multiple === false && values.length > 1)
    )
      throw new SdkError("invalid_input", {
        publicMessage: "Review the source projects before tracking this task.",
      });
    return { field: grouping.field, values };
  };

  return {
    async prepareCard(
      caller,
      input,
      inProject,
    ): ReturnType<NewCards["prepareCard"]> {
      if (!!input.project !== inProject)
        throw new SdkError("invalid_input", {
          publicMessage: inProject
            ? "Choose a project."
            : "Use create-in-project to confirm the project.",
        });
      const membership = input.project
        ? projectChange(await definition(), [], input)
        : undefined;
      // Free text may quote an earlier read. Never trust the model to declare
      // every source: require a decision before widening the chat audience.
      const scope = permissionToVisibilityScope(caller?.permission);
      const confirmInChat = !isVisibleWithinScope(scope, deps.visibility);
      const audience =
        deps.visibility === "shared"
          ? "shared with trusted members and admins"
          : deps.visibility === "public"
            ? "public"
            : "restricted to admins";
      // Keep the audience visible even when the approval preview is clipped.
      const summary = [
        `${confirmInChat ? "Wider audience: " : ""}${audience}`,
        `Add ${truncateText(input.title, 80)}`,
        input.dueDate && `due ${dateWithWeekday(input.dueDate)}`,
        input.project && `project: ${input.project}`,
        input.text && truncateText(input.text, 140),
      ]
        .filter(Boolean)
        .join(" — ");
      return {
        summary,
        revision: JSON.stringify([membership, deps.visibility]),
        confirmInChat,
      };
    },
    async prepareTrack(
      caller,
      input,
    ): Promise<{ summary: string; revision: string }> {
      const membership = await inherited(caller, input);
      return {
        summary: `Track ${truncateText(input.title, 80)} (${deps.visibility})${membership?.values.length ? `; projects: ${membership.values.join(", ")}` : ""}`,
        revision: JSON.stringify([membership, deps.visibility]),
      };
    },
    async track(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Tracking requires a signed-in member");
      if (
        input.entityType === ACTION_ITEM_ENTITY_TYPE ||
        input.sourceId === ACTION_ITEM_INBOX_SOURCE
      ) {
        throw new SdkError("invalid_input", {
          publicMessage:
            "An Inbox task is already in Tasks. Use the existing one.",
        });
      }
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false) return { status: NOT_A_MEMBER };
      const result = await trackInboxItem(
        {
          entityService: context.entityService,
          visibility: deps.visibility,
          now,
        },
        {
          membership: await inherited(caller, input),
          sourceRef: {
            sourceId: input.sourceId,
            entityType: input.entityType,
            entityId: input.entityId,
          },
          title: input.title,
          text: input.text,
          assignee,
          actor: caller.ref,
          actorName: caller.actor.displayName,
        },
      );
      return result.status === "tracked"
        ? {}
        : { status: "This Inbox item is already in Tasks." };
    },
    async create(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Adding a task requires a signed-in member");
      if (
        input.expectedVisibility &&
        input.expectedVisibility !== deps.visibility
      )
        return {
          status:
            "The task audience changed. Review the task before adding it.",
        };
      if (input.sourceDecisionId || input.sourceDecisionHash) {
        const decision =
          input.sourceDecisionId &&
          (await context.entityService.getEntity({
            entityType: "decision",
            id: input.sourceDecisionId,
            visibilityScope: permissionToVisibilityScope(caller.permission),
          }));
        if (
          input.sourceNoteId ||
          input.sourceNoteHash ||
          !decision ||
          !input.sourceDecisionHash ||
          decision.contentHash !== input.sourceDecisionHash ||
          decision.metadata["status"] !== "active" ||
          !input.expectedVisibility ||
          decision.visibility !== "shared" ||
          deps.visibility !== "shared"
        )
          return {
            status:
              "Review the decision again. Only an unchanged, active team decision can be linked to a shared task.",
          };
      }
      if (input.sourceNoteId || input.sourceNoteHash) {
        // Never widen the note’s audience, even if it changed after the handoff.
        const note =
          input.sourceNoteId &&
          (await context.entityService.getEntity({
            entityType: "note",
            id: input.sourceNoteId,
            visibilityScope: permissionToVisibilityScope(caller.permission),
          }));
        if (
          !note ||
          !input.sourceNoteHash ||
          note.contentHash !== input.sourceNoteHash ||
          !input.expectedVisibility ||
          (note.visibility !== "public" && note.visibility !== "shared") ||
          !isVisibleWithinScope(note.visibility, deps.visibility) ||
          (deps.visibility === "restricted" && caller.permission !== "admin")
        )
          return {
            status:
              "The source note changed or cannot be shared with this audience. Review the note before creating a new task.",
          };
      }
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false) return { status: NOT_A_MEMBER };
      await createActionItem(
        {
          entityService: context.entityService,
          visibility: deps.visibility,
          now,
        },
        {
          title: input.title,
          membership: input.project
            ? projectChange(await definition(), [], input)
            : undefined,
          text: input.text ?? "",
          assignee,
          dueDate: input.dueDate,
          actor: caller.ref,
          actorName: caller.actor.displayName,
          // Asked for in a conversation, the card names it, as one the
          // brain found there does.
          origin: input.sourceDecisionId
            ? {
                kind: "board",
                sourceRef: {
                  sourceId: "decision",
                  entityType: "decision",
                  entityId: input.sourceDecisionId,
                },
              }
            : input.sourceNoteId
              ? {
                  kind: "board",
                  sourceRef: {
                    sourceId: "note",
                    entityType: "note",
                    entityId: input.sourceNoteId,
                  },
                }
              : caller.conversation
                ? { kind: "conversation", ...caller.conversation }
                : { kind: "board" },
        },
      );
      return {};
    },
  };
}
