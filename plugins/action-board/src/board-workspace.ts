import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { dateWithWeekday } from "@brains/utils/date";
import { truncateText } from "@brains/utils/string-utils";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import { levelView, type BoardContext, type CardView } from "./board-context";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  ACTION_ITEM_INBOX_SOURCE,
  actionItemSchema,
  actionItemStatusSchema,
  actionItemRevision,
  actionItemTitle,
  isActionItemRevision,
  addActionItemNote,
  createActionItem,
  inboxCardId,
  moveActionItem,
  rewordActionItem,
  trackInboxItem,
  updateActionItemPlan,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import { nextSteps, withNextSteps, type NextStep } from "./next-steps";
import {
  cardProjects,
  projectChange,
  definedProjectGrouping,
  projectMembers,
  projectOptions,
  unknownProject,
} from "./projects";
import {
  ACTION_ITEM_LIFECYCLE,
  STEP_ACTIONS,
  createAction,
  dropAction,
  noteAction,
  rewordAction,
  projectAction,
  planAction,
  takeAction,
  statusLabel,
  trackAction,
  type BoardMember,
  type createInput,
  type moveResultSchema,
  type noteInput,
  type readInput,
  type readOutput,
  type rewordInput,
  type trackInput,
  type updateInput,
} from "./board-actions";
import {
  COLUMNS,
  boardQuerySchema,
  boardWorkspace,
  listAsked,
  toCard,
  toOpenCard,
} from "./board-view";

/** A matrix cell holds at most 100 items. */
const COLUMN_LIMIT = 100;
/** Done shows only the most recently finished cards. */
const DONE_LIMIT = 20;
/** The list shows its cards this many at a time. */
const PAGE_LIMIT = 50;
/** The brain is told of this many next steps, the last changed first. */
const STEPS_LISTED = 25;

function columnLimit(status: ActionItemStatus): number {
  return status === "done" ? DONE_LIMIT : COLUMN_LIMIT;
}

function assignedTo(
  entity: ActionItemEntity,
  assignee: string | undefined,
): boolean {
  return (
    !assignee ||
    entity.metadata.assignedTo?.some(({ id }) => id === assignee) === true
  );
}

/** Which cards a read is after, before any limit. */
interface CardFilter {
  view: CardView;
  /** Matched in the query, so a busy team's Board reads only that member's. */
  assignee?: string | undefined;
  status?: ActionItemStatus | undefined;
  /** Words the card holds. */
  text?: string | undefined;
}

type CardListFilter = NonNullable<
  NonNullable<
    Parameters<BoardContext["entityService"]["countEntities"]>[0]["options"]
  >["filter"]
>;

function storedFilter({
  view,
  assignee,
  status,
  text,
}: CardFilter): CardListFilter {
  return {
    ...(status ? { metadata: { status } } : {}),
    ...(assignee ? { metadataIncludes: { assignedTo: { id: assignee } } } : {}),
    ...(text ? { contentContains: text } : {}),
    ...view,
  };
}

async function boardColumn(
  context: BoardContext,
  filter: CardFilter & { status: ActionItemStatus },
): Promise<ActionItemEntity[]> {
  return context.entityService.listEntities(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: {
        filter: storedFilter(filter),
        sortFields: [{ field: "updated", direction: "desc" }],
        limit: columnLimit(filter.status),
      },
    },
    actionItemSchema,
  );
}

/** A column's cards and how many it holds, which may be more than it shows. */
async function countedColumn(
  context: BoardContext,
  filter: CardFilter & { status: ActionItemStatus },
): Promise<{ cards: ActionItemEntity[]; count: number }> {
  const cards = await boardColumn(context, filter);
  return {
    cards,
    count:
      cards.length < columnLimit(filter.status)
        ? cards.length
        : await context.entityService.countEntities({
            entityType: ACTION_ITEM_ENTITY_TYPE,
            options: { filter: storedFilter(filter) },
          }),
  };
}

/** A next step has no date of its own: its entry's is on the Calendar. */
function dueDateOf(row: ActionItemEntity | NextStep): string | undefined {
  return "entry" in row ? undefined : row.metadata.dueDate;
}

type RowOrder = (
  one: ActionItemEntity | NextStep,
  other: ActionItemEntity | NextStep,
) => number;

const byLastChange: RowOrder = (one, other) =>
  other.updated.localeCompare(one.updated);

/** The earliest due date first; one without comes after those with. */
const byDueDate: RowOrder = (one, other) => {
  const [a, b] = [dueDateOf(one), dueDateOf(other)];
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b);
};

const listOrder =
  (sort: "due" | undefined): RowOrder =>
  (one, other) =>
    (sort ? byDueDate(one, other) : 0) || byLastChange(one, other);

/** Which row of the page each card and step is, from 1: on the board, of its column. */
function pageRows(
  cards: readonly ActionItemEntity[],
  steps: readonly NextStep[],
  perspective: "board" | "list",
  sort: "due" | undefined,
): Map<ActionItemEntity | NextStep, number> {
  const columns =
    perspective === "list"
      ? [[...cards, ...steps].sort(listOrder(sort))]
      : COLUMNS.map(({ status }) => {
          const inside = cards.filter(
            (card) => card.metadata.status === status,
          );
          return status === "open"
            ? [...inside, ...steps].sort(byLastChange)
            : inside;
        });
  return new Map(
    columns.flatMap((rows) =>
      rows.map((shown, index) => [shown, index + 1] as const),
    ),
  );
}

/**
 * One page of the cards a filter leaves, last changed first unless asked by
 * due date. A project's cards are read by their membership, so they come in
 * and are narrowed here.
 */
async function listedCards(
  context: BoardContext,
  filter: CardFilter,
  page: { offset: number; limit: number; sort?: "due" | undefined },
  within: ActionItemEntity[] | undefined,
): Promise<{ cards: ActionItemEntity[]; total: number }> {
  const { offset, limit, sort } = page;
  if (within) {
    const text = filter.text?.toLowerCase();
    const cards = within.filter(
      (card) =>
        assignedTo(card, filter.assignee) &&
        (!filter.status || card.metadata.status === filter.status) &&
        (!text || card.content.toLowerCase().includes(text)),
    );
    return {
      cards: (sort ? [...cards].sort(byDueDate) : cards).slice(
        offset,
        offset + limit,
      ),
      total: cards.length,
    };
  }
  const stored = storedFilter(filter);
  const [cards, total] = await Promise.all([
    context.entityService.listEntities(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        options: {
          filter: stored,
          sortFields: [
            ...(sort
              ? [
                  {
                    field: "dueDate",
                    direction: "asc" as const,
                    nullsLast: true,
                  },
                ]
              : []),
            { field: "updated", direction: "desc" },
          ],
          limit,
          offset,
        },
      },
      actionItemSchema,
    ),
    context.entityService.countEntities({
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: { filter: stored },
    }),
  ]);
  return { cards, total };
}

/** A project's members, split into the board's columns in their stored order. */
function byStatus(entities: ActionItemEntity[]): ActionItemEntity[][] {
  return COLUMNS.map(({ status }) =>
    entities.filter((entity) => entity.metadata.status === status),
  );
}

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

export interface BoardWorkspaceDeps {
  now?: () => Date;
  /** The grouping whose values are projects; the board offers none until the brain defines it. */
  projectGrouping?: string;
  projectPages?: boolean;
  /** The visibility the brain gives action items, for cards tracked from the Inbox. */
  visibility: ContentVisibility;
  /** The brain's members, who cards can be assigned to; none where unknown. */
  members?: () => Promise<readonly BoardMember[]>;
}

const NOT_A_MEMBER = "That person is not a member of this brain.";

type MoveOutcome = z.output<typeof moveResultSchema>;

/** What the Board does, for its page and the agent alike, as the caller. */
async function activeProject(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
  view: CardView,
  grouping: string | undefined,
  project: string | undefined,
): Promise<boolean> {
  if (
    !project ||
    !grouping ||
    !deps.projectPages ||
    !context.entityService.getEntityTypes().includes("project")
  )
    return false;
  const briefs = await context.entityService.listEntities({
    entityType: "project",
    options: {
      filter: {
        visibilityScope: view.visibilityScope,
        metadata: { grouping, value: project },
      },
      limit: 2,
    },
  });
  return briefs.length === 1 && briefs[0]?.metadata["phase"] !== "archived";
}
export interface BoardHandlers {
  now(): Date;
  members(): Promise<BoardMember[]>;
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
  /**
   * The cards by column, newest first, Done only its latest; asked for words
   * or for what was dropped, the cards wherever they stand.
   */
  read(
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>>;
}

/**
 * `cards` says which cards a caller changes. The tools go by level alone, as
 * others may read what they answer; the page adds those of a person's groups.
 */
export function createBoardHandlers(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
  cards: (caller: OperatorCaller) => Promise<CardView> = async (caller) =>
    levelView(caller),
): BoardHandlers {
  const now = (): Date => deps.now?.() ?? new Date();
  const definition = (): ReturnType<typeof definedProjectGrouping> =>
    definedProjectGrouping(context, deps.projectGrouping);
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
  const members = async (): Promise<BoardMember[]> => [
    ...((await deps.members?.()) ?? []),
  ];
  /** The member an action names, or false when it names someone else. */
  const assigneeFor = async (
    assigneeId: string | undefined,
  ): Promise<{ name: string; id: string } | undefined | false> => {
    if (!assigneeId) return undefined;
    const member = (await members()).find(({ id }) => id === assigneeId);
    return member ? { name: member.name, id: `user:${member.id}` } : false;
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
    now,
    members,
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
    async prepareCard(
      caller,
      input,
      inProject,
    ): ReturnType<BoardHandlers["prepareCard"]> {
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
    async read(caller, input): Promise<z.input<typeof readOutput>> {
      if (!caller) throw new Error("The board requires a signed-in member");
      const view = levelView(caller);
      const at = now();
      const grouping = await definition();
      const assignee =
        input.assigned === "me" ? `user:${caller.actor.id}` : undefined;
      const inProject = input.project
        ? grouping
          ? await projectMembers(context, {
              grouping: grouping.key,
              value: input.project,
              view,
            })
          : []
        : undefined;
      const everyone = await members();
      const steps =
        input.card ||
        input.assigned ||
        (input.status && input.status !== "open")
          ? []
          : await nextSteps(context, () => view, {
              grouping,
              project: input.project,
              text: input.q,
            });
      const { present, card, projectKey, ...requested } = input;
      // Only the list takes words, a status or an order, so they mean the list.
      const narrowed = [input.q, input.sort, input.status].some(
        (asked) => asked !== undefined,
      );
      const perspective = narrowed ? "list" : (input.view ?? "board");
      // Says only that the page is the project's own, and grants nothing.
      const inside =
        projectKey !== undefined &&
        projectKey === grouping?.key &&
        (await activeProject(context, deps, view, grouping.key, input.project));
      if (present) {
        if (card !== undefined || (narrowed && input.view === "board"))
          throw new SdkError("invalid_input", {
            publicMessage:
              "The board takes no q, status or sort: leave them out, or read the list. A card is not opened with present.",
          });
        if (
          assignee &&
          !everyone.some((member) => member.id === caller.actor.id)
        )
          throw new SdkError("permission_denied", {
            publicMessage: "Only a member has tasks of their own here.",
          });
        if (
          input.project &&
          (!grouping ||
            (grouping.values && !grouping.values.includes(input.project)) ||
            (!inside &&
              !inProject?.length &&
              !steps.length &&
              !(await activeProject(
                context,
                deps,
                view,
                grouping.key,
                input.project,
              ))))
        )
          throw new SdkError("invalid_input", {
            publicMessage: await unknownProject(
              context,
              grouping?.key,
              view,
              input.project,
            ),
          });
      }
      const columns =
        perspective === "board"
          ? await cardColumns(context, view, assignee, inProject)
          : undefined;
      const { cards: listed, total: cardCount } = columns
        ? {
            cards: COLUMNS.flatMap(
              ({ status }, index) =>
                columns[index]?.cards.slice(0, columnLimit(status)) ?? [],
            ),
            total: columns.reduce((sum, column) => sum + column.count, 0),
          }
        : await listedCards(
            context,
            { view, assignee, status: input.status, text: input.q },
            { offset: 0, limit: COLUMN_LIMIT, sort: input.sort },
            inProject,
          );
      const total = cardCount + steps.length;
      const opened = input.card
        ? inProject
          ? inProject.find((item) => item.id === input.card)
          : await context.entityService.getEntity(
              {
                entityType: ACTION_ITEM_ENTITY_TYPE,
                id: input.card,
                ...view,
              },
              actionItemSchema,
            )
        : null;
      // The page mixes the steps between the cards, so each says its row there.
      const row = steps.length
        ? pageRows(listed, steps, perspective, input.sort)
        : undefined;
      const cards = listed.map((entity) => ({
        ...(row && { row: row.get(entity) }),
        ...toCard(entity, at, grouping?.field),
        revision: actionItemRevision(entity),
      }));
      const open = opened ? toOpenCard(opened, grouping?.field) : undefined;
      // Chat omits the columns on a detail read. Keep pointers to possible
      // answers, not other cards' notes or deadlines. A shared source isn't
      // evidence that a requirement was met.
      const source = open?.status === "blocked" ? open.source : undefined;
      const references =
        source && !input.status && !input.project
          ? cards
              .filter(
                (card) =>
                  card.status === "done" &&
                  card.hasNotes &&
                  card.source?.entityType === source.entityType &&
                  card.source.id === source.id,
              )
              .map(({ id, title }) => ({ id, title }))
          : [];
      return {
        cards,
        ...(steps.length
          ? {
              nextSteps: steps.slice(0, STEPS_LISTED).map((step) => ({
                row: row?.get(step),
                nextStep: step.title,
                entityType: step.entry.entityType,
                entityId: step.entry.id,
                title: step.entry.title,
              })),
            }
          : {}),
        total,
        ...(present && {
          pageView: {
            query: Object.fromEntries(
              Object.entries({
                ...requested,
                ...(inside && { projectKey }),
                view: perspective,
              }).filter(
                (pair): pair is [string, string] => typeof pair[1] === "string",
              ),
            ),
            total,
          },
        }),
        members: everyone,
        ...(everyone.some((member) => member.id === caller.actor.id)
          ? { you: caller.actor.id }
          : {}),
        ...(open ? { open } : {}),
        ...(references.length
          ? { sameSourceDoneCardsWithNotes: references }
          : {}),
      };
    },
  };
}

/** What the list is narrowed to, and which of its pages it shows. */
interface ListShown extends NonNullable<ReturnType<typeof listAsked>> {
  offset: number;
  limit: number;
  total: number;
}

/** The cards a page shows, as columns or as a list. */
interface CardsShown {
  shown: (ActionItemEntity | NextStep)[];
  counts: number[];
  list?: ListShown;
}

/** Both the tool and the page count complete columns before trimming the preview. */
async function cardColumns(
  context: BoardContext,
  view: CardView,
  assignee: string | undefined,
  inProject: ActionItemEntity[] | undefined,
): Promise<{ cards: ActionItemEntity[]; count: number }[]> {
  return inProject
    ? byStatus(inProject.filter((card) => assignedTo(card, assignee))).map(
        (cards) => ({ cards, count: cards.length }),
      )
    : Promise.all(
        COLUMNS.map(({ status }) =>
          countedColumn(context, { status, view, assignee }),
        ),
      );
}

/** Registers the Board workspace; a no-op where Studio does not run. */
export async function registerBoardWorkspace(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
): Promise<string | undefined> {
  const handlers = createBoardHandlers(
    context,
    deps,
    async (caller) => (await context.cardReach(caller)).changes,
  );
  const { now, members } = handlers;

  /** What the columns show and how many each holds. */
  const readColumns = async (
    view: CardView,
    assignee: string | undefined,
    inProject: ActionItemEntity[] | undefined,
    steps: readonly NextStep[],
  ): Promise<CardsShown> => {
    const columns = await cardColumns(context, view, assignee, inProject);
    return {
      // Reads come newest first, so Done keeps the latest finished.
      shown: COLUMNS.flatMap(({ status }, index) => {
        const cards = columns[index]?.cards ?? [];
        const rows =
          status === "open" ? [...cards, ...steps].sort(byLastChange) : cards;
        return rows.slice(0, columnLimit(status));
      }),
      counts: COLUMNS.map(
        ({ status }, index) =>
          (columns[index]?.count ?? 0) + (status === "open" ? steps.length : 0),
      ),
    };
  };

  /** The page of the list that was asked for, as it was narrowed. */
  const readList = async (
    asked: Omit<ListShown, "limit" | "total">,
    view: CardView,
    assignee: string | undefined,
    inProject: ActionItemEntity[] | undefined,
    steps: readonly NextStep[],
  ): Promise<CardsShown> => {
    const { q, status, sort, offset } = asked;
    const { rows, total } = await withNextSteps<ActionItemEntity>(
      steps,
      { offset, limit: PAGE_LIMIT },
      listOrder(sort),
      (page) =>
        listedCards(
          context,
          { view, assignee, status, text: q },
          { ...page, sort },
          inProject,
        ),
    );
    return {
      shown: rows,
      counts: [],
      list: { ...asked, limit: PAGE_LIMIT, total },
    };
  };

  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: boardWorkspace,
      stepEntry: async (caller, address) =>
        context.entityService.getEntity({
          ...address,
          ...(await context.cardReach(caller)).changes,
        }),
      bind: (bindingContext) =>
        boardWorkspace.bind(bindingContext, {
          // A card links to whatever its source is: a summary or an Inbox item's entity.
          listEntityTypes: () => context.entityService.getEntityTypes(),
          load: async ({ caller, query }) => {
            if (!caller)
              throw new Error("The board requires a signed-in member");
            const { view, canUpdate, viewOf } = await context.cardReach(caller);
            const { visibilityScope } = view;
            /** Read through a group alone: theirs to change only by right. */
            const readOnly = (entity: ActionItemEntity): boolean =>
              !canUpdate &&
              !isVisibleWithinScope(entity.visibility, visibilityScope);
            const at = now();
            const asked = query.get(boardQuerySchema);
            const definition = await definedProjectGrouping(
              context,
              deps.projectGrouping,
            );
            const grouping = definition?.key;
            const project =
              definition &&
              asked.project?.trim() &&
              asked.project.length <= 160 &&
              (!definition.values || definition.values.includes(asked.project))
                ? asked.project
                : undefined;
            if (
              (asked.project && !project) ||
              (asked.projectKey !== undefined && asked.projectKey !== grouping)
            )
              throw new Error(
                "Project unavailable. Open its tasks again from the project.",
              );
            const hasBrief = await activeProject(
              context,
              deps,
              view,
              grouping,
              project,
            );
            if (asked.projectKey !== undefined && !hasBrief)
              throw new Error(
                "Project unavailable. Open its tasks again from the project.",
              );
            const options = grouping
              ? await projectOptions(context, grouping, view, project)
              : [];
            const everyone = await members();
            const you = everyone.find(
              (member) => member.id === caller.actor.id,
            )?.id;
            if (asked.assigned === "me" && !you)
              throw new Error("Your Board membership is unavailable.");
            const mine = asked.assigned === "me";
            const assignee = mine ? `user:${you}` : undefined;
            const inProject =
              grouping && project
                ? await projectMembers(context, {
                    grouping,
                    value: project,
                    view,
                  })
                : undefined;
            const narrowed = listAsked(asked);
            // Nobody is named on a next step, and it is always still to do.
            const steps =
              mine || (narrowed?.status && narrowed.status !== "open")
                ? []
                : await nextSteps(context, viewOf, {
                    grouping: definition,
                    project,
                    text: narrowed?.q,
                  });
            const { shown, counts, list } = narrowed
              ? await readList(
                  { ...narrowed, offset: asked.offset },
                  view,
                  assignee,
                  inProject,
                  steps,
                )
              : await readColumns(view, assignee, inProject, steps);
            const selected = asked.card;
            const track = await inboxPreview(context, caller, asked, view);
            const opened = selected
              ? inProject
                ? inProject.find((item) => item.id === selected)
                : await context.entityService.getEntity(
                    {
                      entityType: ACTION_ITEM_ENTITY_TYPE,
                      id: selected,
                      ...view,
                    },
                    actionItemSchema,
                  )
              : null;
            return {
              members: everyone,
              mine,
              cardVisibility: deps.visibility,
              ...(you ? { you } : {}),
              rows: shown.map((row) =>
                "entry" in row
                  ? row
                  : {
                      ...toCard(row, at, definition?.field),
                      readOnly: readOnly(row),
                    },
              ),
              counts,
              ...(list ? { list } : {}),
              ...(opened
                ? {
                    open: {
                      ...toOpenCard(opened, definition?.field),
                      readOnly: readOnly(opened),
                    },
                  }
                : selected
                  ? { gone: selected }
                  : {}),
              canTake: canUpdate,
              ...(track ? { track } : {}),
              ...(grouping
                ? {
                    projects: {
                      options,
                      values: definition.values,
                      multiple: definition.multiple,
                      ...(project
                        ? {
                            selected: {
                              name: project,
                              hasBrief,
                              // Studio names the grouping for its own tab.
                              inside: asked.projectKey !== undefined,
                            },
                          }
                        : {}),
                    },
                  }
                : {}),
            };
          },
          actions: [
            ...STEP_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                handlers.step(caller, action.name, input),
              ),
            ),
            dropAction.bind(bindingContext, ({ caller, input }) =>
              handlers.step(caller, dropAction.name, input),
            ),
            trackAction.bind(bindingContext, ({ caller, input }) =>
              handlers.track(caller, input),
            ),
            createAction.bind(bindingContext, ({ caller, input }) =>
              handlers.create(caller, input),
            ),
            planAction.bind(bindingContext, async ({ caller, input }) => {
              if (!caller) throw new SdkError("unauthenticated");
              const denied = new SdkError("conflict", {
                publicMessage:
                  "Refresh the project. Check task ownership, dependencies and milestone.",
              });
              const {
                project,
                id,
                revision,
                commitment,
                dependsOn,
                milestone,
              } = input;
              const definition = await definedProjectGrouping(
                context,
                deps.projectGrouping,
              );
              if (
                !definition ||
                !(await members()).some((m) => m.id === caller.actor.id) ||
                new Set(dependsOn).size !== dependsOn.length
              )
                throw denied;
              const { view, canUpdate } = await context.cardReach(caller);
              if (!canUpdate)
                throw new SdkError("permission_denied", {
                  publicMessage: "You cannot change these tasks.",
                });
              const cards = await projectMembers(context, {
                grouping: definition.key,
                value: project,
                view,
              });
              const byId = new Map(cards.map((c) => [c.id, c]));
              const card = byId.get(id);
              if (
                !card ||
                !isActionItemRevision(card, revision) ||
                card.metadata.assignedTo?.length !== 1 ||
                !assignedTo(card, `user:${caller.actor.id}`) ||
                ["done", "dropped"].includes(card.metadata.status)
              )
                throw denied;
              // Never copy a private reference into a wider audience or follow a missing edge as if complete.
              const todo = [...dependsOn],
                seen = new Set<string>();
              while (todo.length) {
                const key = todo.pop();
                if (!key || key === id) throw denied;
                if (seen.has(key)) continue;
                seen.add(key);
                const dependency = byId.get(key);
                if (
                  dependency?.visibility !== "shared" ||
                  card.visibility !== "shared" ||
                  dependency.metadata.status === "dropped"
                )
                  throw denied;
                todo.push(...(dependency.metadata.dependsOn ?? []));
              }
              if (milestone) {
                if (
                  card.visibility !== "shared" ||
                  !definition.types.includes("milestone")
                )
                  throw denied;
                let offset = 0;
                for (;;) {
                  const page = await context.groupings.queryGroupingMembers({
                    grouping: definition.key,
                    value: project,
                    entityTypes: ["milestone"],
                    // Only a shared one can be linked, whatever they read.
                    visibilityScope: view.visibilityScope,
                    limit: 100,
                    offset,
                    sort: "updated-desc",
                  });
                  const item = page.entities.find(
                    (row) => row.id === milestone,
                  );
                  if (item) {
                    if (
                      item.visibility !== "shared" ||
                      item.metadata["status"] === "cancelled"
                    )
                      throw denied;
                    break;
                  }
                  offset += page.entities.length;
                  if (!page.entities.length || offset >= page.total)
                    throw denied;
                }
              }
              const result = await updateActionItemPlan(
                { entityService: context.entityService, ...view },
                {
                  id,
                  revision,
                  planning: { commitment, dependsOn, milestone },
                },
              );
              if (result.status !== "written") throw denied;
              return {};
            }),
            takeAction.bind(bindingContext, async ({ caller, input }) => {
              if (!caller) throw new SdkError("unauthenticated");
              const { view, canUpdate } = await context.cardReach(caller);
              if (!canUpdate)
                throw new SdkError("permission_denied", {
                  publicMessage: "You cannot change these tasks.",
                });
              const member = (await members()).find(
                (m) => m.id === caller.actor.id,
              );
              if (!member)
                throw new SdkError("permission_denied", {
                  publicMessage: NOT_A_MEMBER,
                });
              const definition = await definedProjectGrouping(
                context,
                deps.projectGrouping,
              );
              const card = await context.entityService.getEntity(
                {
                  entityType: ACTION_ITEM_ENTITY_TYPE,
                  id: input.id,
                  ...view,
                },
                actionItemSchema,
              );
              const unavailable = new SdkError("conflict", {
                publicMessage:
                  "This task was taken or changed. Refresh to see who has it.",
              });
              if (
                !card ||
                !definition ||
                card.metadata.status !== "open" ||
                card.metadata.assignedTo?.length ||
                !cardProjects(card, definition.field).includes(input.project)
              )
                throw unavailable;
              const result = await updateActionItemPlan(
                { entityService: context.entityService, ...view },
                {
                  id: card.id,
                  revision: card.contentHash,
                  assignee: { id: `user:${member.id}`, name: member.name },
                },
              );
              if (result.status !== "written") throw unavailable;
              return {};
            }),
            projectAction.bind(bindingContext, async ({ caller, input }) => {
              await handlers.prepareUpdate(caller, input);
              return handlers.update(caller, input);
            }),
            noteAction.bind(bindingContext, ({ caller, input }) =>
              handlers.note(caller, input),
            ),
            rewordAction.bind(bindingContext, ({ caller, input }) =>
              handlers.reword(caller, input),
            ),
          ],
        }),
    }),
  );
}
export const BOARD_WORKSPACE_ID = "action-board:board";

/** A Board link is not authority to read the Admin Inbox. Look up only
 * a current item, never text supplied in a URL or an original message. */
async function inboxPreview(
  context: BoardContext,
  caller: OperatorCaller,
  query: z.output<typeof boardQuerySchema>,
  view: CardView,
): Promise<
  | {
      sourceId: string;
      entityType: string;
      entityId: string;
      title: string;
      summary: string;
      tracked: boolean;
    }
  | undefined
> {
  const {
    trackSource: sourceId,
    trackType: entityType,
    trackId: entityId,
  } = query;
  if (
    !sourceId ||
    !entityType ||
    !entityId ||
    sourceId === ACTION_ITEM_INBOX_SOURCE
  )
    return undefined;
  const ref = { sourceId, entityType, entityId };
  const card = await context.entityService.getEntity({
    entityType: ACTION_ITEM_ENTITY_TYPE,
    id: inboxCardId(ref),
    ...view,
  });
  if (card) return { ...ref, title: "", summary: "", tracked: true };
  if (caller.permission !== "admin" || caller.conversation) return undefined;
  const source = context.inbox.getSource(sourceId);
  if (!source) return undefined;
  const item = (await source.list()).find(
    ({ entityRef }) =>
      entityRef?.entityType === entityType && entityRef.entityId === entityId,
  );
  if (!item) return undefined;
  return {
    ...ref,
    title: item.title.slice(0, 160),
    summary: (item.summary ?? "").slice(0, 500),
    tracked: false,
  };
}

/** Only the item's identity travels in the link. */
export function trackHref(
  boardUrl: string,
  sourceId: string,
  item: {
    entityRef?: { entityType: string; entityId: string } | undefined;
  },
): string | undefined {
  if (!item.entityRef) return undefined;
  const query = new URLSearchParams({
    trackSource: sourceId,
    trackType: item.entityRef.entityType,
    trackId: item.entityRef.entityId,
  });
  return `${boardUrl}?${query.toString()}`;
}
