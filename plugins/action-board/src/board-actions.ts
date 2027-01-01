import {
  defineAction,
  defineWorkspaceAction,
  defineRead,
  entityLifecycleSchema,
  workspaceActionOf,
  type ActionDefinition,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type ReadDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemStatusSchema,
  type ActionItemStatus,
} from "@brains/action-items";

/** Catalog links accept entity ids up to this length. */
export const LINKABLE_ID_LENGTH: number = 120;

/**
 * Where an action item stands, and the steps between. The board's card moves
 * follow it, the shell refuses a step the card's state does not allow, and
 * Studio draws it on the item's own page.
 */
export const ACTION_ITEM_LIFECYCLE_INPUT: EntityLifecycleInput = {
  entityType: ACTION_ITEM_ENTITY_TYPE,
  initial: "open",
  states: [
    { id: "open", label: "To do" },
    { id: "doing", label: "Doing" },
    { id: "blocked", label: "Blocked", tone: "warn" },
    { id: "done", label: "Done", tone: "good" },
    { id: "dropped", label: "Dropped", aside: true },
  ],
  // In the order a card shows them.
  steps: [
    { action: "start", label: "Start", from: ["open"], to: "doing" },
    { action: "start", label: "Resume", from: ["blocked"], to: "doing" },
    { action: "block", label: "Block", from: ["open", "doing"], to: "blocked" },
    {
      action: "finish",
      label: "Mark done",
      from: ["open", "doing", "blocked"],
      to: "done",
      primary: true,
    },
    { action: "reopen", label: "To do", from: ["doing"], to: "open" },
    {
      action: "reopen",
      label: "Reopen",
      from: ["done", "dropped"],
      to: "open",
    },
    {
      action: "drop",
      label: "Drop",
      from: ["open", "doing", "blocked", "done"],
      to: "dropped",
    },
  ],
};

export const ACTION_ITEM_LIFECYCLE: EntityLifecycle =
  entityLifecycleSchema.parse(ACTION_ITEM_LIFECYCLE_INPUT);

export function statusLabel(status: ActionItemStatus): string {
  return (
    ACTION_ITEM_LIFECYCLE.states.find((state) => state.id === status)?.label ??
    status
  );
}

export const cardSchema: z.ZodObject<{
  projects: z.ZodOptional<z.ZodArray<z.ZodString>>;
  id: z.ZodString;
  title: z.ZodString;
  status: typeof actionItemStatusSchema;
  assignees: z.ZodArray<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodString>;
  overdue: z.ZodBoolean;
  hasNotes: z.ZodOptional<z.ZodLiteral<true>>;
  age: z.ZodString;
  place: z.ZodOptional<z.ZodString>;
  source: z.ZodOptional<
    z.ZodObject<{
      label: z.ZodString;
      entityType: z.ZodString;
      id: z.ZodString;
    }>
  >;
}> = z.object({
  id: z.string(),
  title: z.string(),
  projects: z.array(z.string()).optional(),
  status: actionItemStatusSchema,
  assignees: z.array(z.string()),
  /** When it is due, as YYYY-MM-DD; most cards have none. */
  dueDate: z.string().optional(),
  /** Still to do and past its due date. */
  overdue: z.boolean(),
  hasNotes: z.literal(true).optional(),
  age: z.string(),
  place: z.string().optional(),
  /** The entity the card came from; a card added on the board has none. */
  source: z
    .object({
      label: z.string(),
      entityType: z.string(),
      id: z.string(),
    })
    .optional(),
});

export const openCardSchema: z.ZodObject<{
  projects: z.ZodOptional<z.ZodArray<z.ZodString>>;
  id: z.ZodString;
  revision: z.ZodString;
  wordsRevision: z.ZodString;
  title: z.ZodString;
  text: z.ZodOptional<z.ZodString>;
  status: typeof actionItemStatusSchema;
  statusContext: z.ZodOptional<z.ZodString>;
  assignees: z.ZodArray<z.ZodString>;
  requesters: z.ZodArray<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodString>;
  channel: z.ZodString;
  notes: z.ZodOptional<z.ZodString>;
  source: z.ZodOptional<
    z.ZodObject<{
      label: z.ZodString;
      entityType: z.ZodString;
      id: z.ZodString;
    }>
  >;
}> = z.object({
  id: z.string(),
  revision: z.string(),
  /** The version of its title and text alone. */
  wordsRevision: z.string(),
  projects: z.array(z.string()).optional(),
  title: z.string(),
  /** The card's own words, when they say more than its title. */
  text: z.string().optional(),
  status: actionItemStatusSchema,
  statusContext: z.string().optional(),
  assignees: z.array(z.string()),
  requesters: z.array(z.string()),
  dueDate: z.string().optional(),
  channel: z.string(),
  notes: z.string().optional(),
  /** The entity the card came from; a card added on the board has none. */
  source: z
    .object({ label: z.string(), entityType: z.string(), id: z.string() })
    .optional(),
});

export const memberSchema: z.ZodObject<{ id: z.ZodString; name: z.ZodString }> =
  z.object({ id: z.string(), name: z.string() });

/** A brain member a card can be assigned to. */
export type BoardMember = z.output<typeof memberSchema>;

export type OpenCard = z.output<typeof openCardSchema>;

export type BoardCard = z.output<typeof cardSchema>;

/**
 * What went wrong with a board action, in a sentence for the person who ran
 * it. An action that worked says nothing: the board itself shows the change.
 */
export const moveResultSchema: z.ZodObject<{
  status: z.ZodOptional<z.ZodString>;
}> = z.object({ status: z.string().optional() });

/**
 * A step on a card: the entry it moves and, from the board, the column the
 * card was seen in. Studio names only the entry.
 */
const stepInput: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  from: z.ZodOptional<typeof actionItemStatusSchema>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  from: actionItemStatusSchema.optional(),
});

type BoardStep<TName extends string> = ActionDefinition<
  TName,
  typeof stepInput,
  typeof moveResultSchema
>;

/** A card's step, as the agent takes it: the action item it moves. */
function stepAction<const TName extends string>(
  name: TName,
  description: string,
): BoardStep<TName> {
  return defineAction({
    name,
    description: `${description} Takes the card as { entityType: "action-item", entityId }.`,
    ...(name === "start" || name === "finish"
      ? {
          agentRequest: `Does the person explicitly ask to ${name === "start" ? "start or resume work on a task, a Board card (move to Doing)" : "mark a task, a Board card, done or close it out"}? Accept clear equivalents in any language. Handling an item, checking on a blocker or resuming a review does not request a card move.`,
        }
      : {}),
    permission: "trusted",
    lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
    input: stepInput,
    output: moveResultSchema,
  });
}

export const boardStart: BoardStep<"start"> = stepAction(
  "start",
  "Start a card, or resume a blocked one: it moves to Doing.",
);
export const boardBlock: BoardStep<"block"> = stepAction(
  "block",
  "Mark a card to do or under way as blocked.",
);
export const boardFinish: BoardStep<"finish"> = stepAction(
  "finish",
  "Mark a card done directly from To do, Doing or Blocked. Do not start or resume it first.",
);
export const boardReopen: BoardStep<"reopen"> = stepAction(
  "reopen",
  "Move a card under way or done back to To do.",
);
export const boardDrop: BoardStep<"drop"> = defineAction({
  name: "drop",
  description:
    'Drop a card off the board; its list keeps it, under Dropped. Takes the card as { entityType: "action-item", entityId }.',
  permission: "trusted",
  destructive: true,
  confirmation: {
    kind: "static",
    message:
      "Drop this task? It leaves the board; the list keeps it, under Dropped.",
  },
  lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
  input: stepInput,
  output: moveResultSchema,
});

/** The columns of the Board; a dropped card is on none. */
const boardStatusSchema: z.ZodEnum<{
  open: "open";
  doing: "doing";
  blocked: "blocked";
  done: "done";
}> = z.enum(["open", "doing", "blocked", "done"]);

const projectValue = z
  .string()
  .max(160)
  .refine((value) => value === "" || value.trim().length > 0);
export const updateInput: z.ZodObject<{
  project: z.ZodOptional<z.ZodString>;
  previousProject: z.ZodOptional<z.ZodString>;
  id: z.ZodString;
  revision: z.ZodString;
  status: z.ZodOptional<typeof boardStatusSchema>;
  assigneeId: z.ZodOptional<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodISODate>;
}> = z.object({
  project: projectValue.optional(),
  previousProject: projectValue.optional(),
  id: z.string().min(1),
  revision: z
    .string()
    .min(1)
    .describe("Copy the card's revision, as listed. Moving the card keeps it."),
  status: boardStatusSchema
    .optional()
    .describe(
      "Only beside a new date, owner or project in this call: the column the card goes to. open is To do, and reopening is open. To only mark a card done, start, block or reopen it, use system_transition.",
    ),
  assigneeId: z.string().trim().min(1).max(200).optional(),
  dueDate: z.iso.date().optional(),
});

export const boardUpdate: ActionDefinition<
  "update",
  typeof updateInput,
  typeof moveResultSchema
> = defineAction({
  name: "update",
  description:
    "Change a card's dueDate (YYYY-MM-DD), owner (assigneeId from members; for me use `you`) or confirmed project membership, and its status when it is to move as well. One call with an item for every card; each item holds everything they asked of that card, for 'reopen it and set a date' both status and dueDate. What an item leaves out stays as it is and is not done later. When nothing but the column changes, use system_transition instead. Take id and revision from the list. Use project to add an exact value, previousProject to remove one, both to replace one. Never guess from titles. Giving the current owner until a date is a deadline change, not reassignment: leave assigneeId out, and the existing owner stays even if not listed in members. Only for a requested reassignment: if `you` is absent for 'assign to me', or a new owner is missing from members, do NOT call update, even for the date. Ask whether to change only the date or choose someone else.",
  permission: "trusted",
  confirmation: { kind: "prepared" },
  input: updateInput,
  output: moveResultSchema,
});

export const noteInput: z.ZodObject<{
  id: z.ZodString;
  text: z.ZodString;
  notesRevision: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: z.string().describe("The card's id."),
  notesRevision: z.string().min(1).optional(),
  text: z.string().trim().min(1).max(2_000),
});
export const boardNote: ActionDefinition<
  "note",
  typeof noteInput,
  typeof moveResultSchema
> = defineAction({
  name: "note",
  description:
    "Append a note to an existing task (Board card) under the caller's name. A reason for moving a card is not a request for a note. For deadlines or assignments use update.",
  agentRequest:
    "Did the user explicitly ask to record a note or comment on a card? A move requested with a note to add counts; a reason alone does not. Reject advice, negations, hypothetical or merely quoted requests. If requested, quote the short verbatim clause asking for the note, not the entire move.",
  permission: "trusted",
  input: noteInput,
  output: moveResultSchema,
});

/** The longest text a card's page edits; a longer one is for the editor. */
export const CARD_TEXT_LENGTH = 20_000;
export const rewordInput: z.ZodObject<{
  id: z.ZodString;
  wordsRevision: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  text: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: z.string().min(1).describe("The card's id."),
  wordsRevision: z
    .string()
    .min(1)
    .describe(
      "For a new title alone, the card's listed revision. For its text, open.wordsRevision from the opened card.",
    ),
  title: z.string().trim().min(1).max(500).optional(),
  text: z.string().max(CARD_TEXT_LENGTH).optional(),
});
export const boardReword: ActionDefinition<
  "reword",
  typeof rewordInput,
  typeof moveResultSchema
> = defineAction({
  name: "reword",
  description:
    "Change a card's title or text. A new title alone goes straight from the list. For its text, open the card first for wordsRevision and its current words. Send only what changes; text replaces the whole text.",
  agentRequest:
    "Did the user explicitly ask to change, correct or rewrite this card's title or text? A question about the wording, or a suggestion they have not accepted, is not a request.",
  permission: "trusted",
  input: rewordInput,
  output: moveResultSchema,
});

export const trackInput: z.ZodObject<{
  sourceId: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
  title: z.ZodString;
  text: z.ZodString;
  assigneeId: z.ZodOptional<z.ZodString>;
}> = z.object({
  sourceId: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  title: z.string().trim().min(1).max(500),
  text: z.string().max(4_000),
  /** The member who should do it. */
  assigneeId: z.string().max(200).optional(),
});
export const boardTrack: ActionDefinition<
  "track",
  typeof trackInput,
  typeof moveResultSchema
> = defineAction({
  name: "track",
  description:
    "Track an Inbox item as a card that links back to it: the item's sourceId, and the entity it names as entityType and entityId.",
  permission: "trusted",
  input: trackInput,
  confirmation: { kind: "prepared", conditional: true },
  output: moveResultSchema,
});

export const createInput: z.ZodObject<{
  project: z.ZodOptional<z.ZodString>;
  sourceNoteId: z.ZodOptional<z.ZodString>;
  sourceNoteHash: z.ZodOptional<z.ZodString>;
  sourceDecisionId: z.ZodOptional<z.ZodString>;
  sourceDecisionHash: z.ZodOptional<z.ZodString>;
  expectedVisibility: z.ZodOptional<typeof contentVisibilitySchema>;
  title: z.ZodString;
  text: z.ZodOptional<z.ZodString>;
  assigneeId: z.ZodOptional<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodISODate>;
}> = z.object({
  project: projectValue.optional(),
  sourceNoteId: z.string().max(LINKABLE_ID_LENGTH).optional(),
  sourceNoteHash: z.string().max(256).optional(),
  sourceDecisionId: z.string().max(LINKABLE_ID_LENGTH).optional(),
  sourceDecisionHash: z.string().max(256).optional(),
  expectedVisibility: contentVisibilitySchema.optional(),
  title: z.string().trim().min(1).max(500),
  text: z.string().max(4_000).optional(),
  /** The member who should do it. */
  assigneeId: z
    .string()
    .max(200)
    .optional()
    .describe("A member's id, as action-board_list lists them."),
  /** When it is due, as a calendar date (YYYY-MM-DD). */
  dueDate: z.iso.date().optional(),
});
export const boardCreate: ActionDefinition<
  "create",
  typeof createInput,
  typeof moveResultSchema
> = defineAction({
  name: "create",
  description:
    "Add a card (a task, to-do or action item) without a project to To do; never system_create. For a project use create-in-project instead. Supply a title, and text, dueDate (YYYY-MM-DD) and assigneeId when asked. The caller's own member id is action-board_list's `you`; with no `you`, the caller is not a member, so add their card unassigned and say so rather than ask.",
  permission: "trusted",
  input: createInput,
  output: moveResultSchema,
});

// Adding a project membership always requires review, regardless of audience.
export const createInProject: ActionDefinition<
  "create-in-project",
  typeof createInput,
  typeof moveResultSchema
> = defineAction({
  name: "create-in-project",
  permission: "trusted",
  description:
    "Create a Board card (a task or action item) with an explicitly requested project (exact value, never inferred from a title). Supply title and project, optionally text, dueDate and assigneeId.",
  input: createInput,
  output: moveResultSchema,
  confirmation: { kind: "prepared" },
});

export const readInput: z.ZodObject<
  {
    view: z.ZodOptional<z.ZodEnum<{ board: "board"; list: "list" }>>;
    sort: z.ZodOptional<z.ZodLiteral<"due">>;
    present: z.ZodOptional<z.ZodBoolean>;
    projectKey: z.ZodOptional<z.ZodString>;
    project: z.ZodOptional<z.ZodString>;
    assigned: z.ZodOptional<z.ZodLiteral<"me">>;
    status: z.ZodOptional<
      z.ZodEnum<{
        open: "open";
        doing: "doing";
        blocked: "blocked";
        done: "done";
        dropped: "dropped";
      }>
    >;
    q: z.ZodOptional<z.ZodString>;
    card: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  view: z
    .enum(["board", "list"])
    .optional()
    .describe(
      "The columns (board), or a list, which alone takes q, status and sort. The board when left out, unless one of those is given.",
    ),
  sort: z
    .literal("due")
    .optional()
    .describe("List by earliest due date, undated cards last."),
  present: z
    .boolean()
    .optional()
    .describe(
      "True when they ask to open, show, see, list, narrow, widen, sort or switch tasks ('show my tasks', 'the tasks for River Voices', 'only the blocked ones', 'as a board', 'due first', 'all of them again'): Studio then shows this selection on the Tasks page, or offers a link to it. The other fields are the whole selection: repeat every filter that stays, leave out one they drop. Then answer with the facts in a sentence, not a list, and say nothing about the page or view itself. Absent for a question about them, such as how many, which, who or when, to find a task to change, and with card.",
    ),
  projectKey: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Only as the open page gives it. Otherwise leave it out: it is not a project's name or id.",
    ),
  project: projectValue
    .min(1)
    .optional()
    .describe(
      "Only the tasks of this project, by the name they gave. Never infer it from a title or channel. Omit to find a card across the Board, and for all projects.",
    ),
  assigned: z
    .literal("me")
    .optional()
    .describe("Only the cards assigned to the caller."),
  status: z
    .enum(["open", "doing", "blocked", "done", "dropped"])
    .optional()
    .describe(
      "Only the cards that stand here. Without it, dropped cards are left out.",
    ),
  q: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("Only the cards holding these exact words, wherever they stand."),
  card: z
    .string()
    .optional()
    .describe("A card's id, to read its text and notes as well."),
});
const cardRef: z.ZodObject<Pick<typeof cardSchema.shape, "id" | "title">> =
  cardSchema.pick({ id: true, title: true });

/** Tasks and next steps are two lists here and one on the page. */
const pageRow: z.ZodOptional<z.ZodNumber> = z
  .number()
  .int()
  .positive()
  .optional()
  .describe(
    "Which row of the page it is, tasks and next steps counted together: 1 is the first. On the board, in its own column.",
  );
/** A card as it is listed, with the version a change of it names. */
const listedCardSchema: z.ZodObject<
  { row: typeof pageRow } & (typeof cardSchema)["shape"] & {
      revision: z.ZodString;
    }
> = z.object({ row: pageRow, ...cardSchema.shape, revision: z.string() });
/** Work another entry waits for: that entry's own, so no card. */
const listedStepSchema: z.ZodObject<{
  row: typeof pageRow;
  nextStep: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
  title: z.ZodString;
}> = z.object({
  row: pageRow,
  nextStep: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  title: z.string(),
});

const pageView: z.ZodObject<
  { query: z.ZodRecord<z.ZodString, z.ZodString>; total: z.ZodNumber },
  z.core.$strict
> = z.strictObject({
  query: z.record(z.string(), z.string()),
  total: z.number().int().nonnegative(),
});
export const readOutput: z.ZodObject<{
  pageView: z.ZodOptional<typeof pageView>;
  total: z.ZodNumber;
  cards: z.ZodArray<typeof listedCardSchema>;
  nextSteps: z.ZodOptional<z.ZodArray<typeof listedStepSchema>>;
  sameSourceDoneCardsWithNotes: z.ZodOptional<z.ZodArray<typeof cardRef>>;
  members: z.ZodArray<typeof memberSchema>;
  you: z.ZodOptional<z.ZodString>;
  open: z.ZodOptional<typeof openCardSchema>;
}> = z.object({
  total: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Matching tasks, including entry next steps, before display limits. Both lists can be previews.",
    ),
  pageView: pageView.optional(),
  cards: z.array(listedCardSchema),
  /** To do as well, but for the entry each belongs to: change it there. */
  nextSteps: z.array(listedStepSchema).optional(),
  sameSourceDoneCardsWithNotes: z.array(cardRef).optional(),
  /** Who a card can be assigned to: the brain's members. */
  members: z.array(memberSchema),
  /** The caller's own member id, when they are a member. */
  you: z.string().optional(),
  open: openCardSchema.optional(),
});
export const boardRead: ReadDefinition<
  "list",
  typeof readInput,
  typeof readOutput
> = defineRead({
  name: "list",
  description:
    "List Board action items, which people also call tasks (id, status, assignees, due date, revision), assignable members and `you` (your member id). For moves, notes and updates use the listed id, status and revision directly without a second read. For details pass only `card` with the exact cards[].id. Read its own text, notes and wordsRevision from `open`. If a filter misses the card, list once without filters. Before prioritizing blocked work, open each blocker and relevant Done cards, especially those with `hasNotes`. A Done card's text describes the past task, not its current status. `nextSteps` are to do too, for the entries they name: change them there, never as cards.",
  permission: "trusted",
  input: readInput,
  output: readOutput,
});

export const startAction: WorkspaceActionDefinition<
  "start",
  typeof stepInput,
  typeof moveResultSchema
> = workspaceActionOf(boardStart, { label: "Start" });
export const blockAction: WorkspaceActionDefinition<
  "block",
  typeof stepInput,
  typeof moveResultSchema
> = workspaceActionOf(boardBlock, { label: "Block" });
export const finishAction: WorkspaceActionDefinition<
  "finish",
  typeof stepInput,
  typeof moveResultSchema
> = workspaceActionOf(boardFinish, { label: "Mark done" });
export const reopenAction: WorkspaceActionDefinition<
  "reopen",
  typeof stepInput,
  typeof moveResultSchema
> = workspaceActionOf(boardReopen, { label: "Reopen" });

export const STEP_ACTIONS: readonly [
  typeof startAction,
  typeof blockAction,
  typeof finishAction,
  typeof reopenAction,
] = [startAction, blockAction, finishAction, reopenAction] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];

export const noteAction: WorkspaceActionDefinition<
  "note",
  typeof noteInput,
  typeof moveResultSchema
> = workspaceActionOf(boardNote, { label: "Add a note" });

export const rewordAction: WorkspaceActionDefinition<
  "reword",
  typeof rewordInput,
  typeof moveResultSchema
> = workspaceActionOf(boardReword, { label: "Edit text" });

export const trackAction: WorkspaceActionDefinition<
  "track",
  typeof trackInput,
  typeof moveResultSchema
> = defineWorkspaceAction({
  name: "track",
  permission: "trusted",
  input: trackInput,
  output: moveResultSchema,
  agent: false,
  label: "Track as a task",
});

export const createAction: WorkspaceActionDefinition<
  "create",
  typeof createInput,
  typeof moveResultSchema
> = workspaceActionOf(boardCreate, { label: "New task" });

export const dropAction: WorkspaceActionDefinition<
  "drop",
  typeof stepInput,
  typeof moveResultSchema
> = workspaceActionOf(boardDrop, { label: "Drop" });

const projectInput: z.ZodObject<
  Pick<
    typeof updateInput.shape,
    "id" | "revision" | "previousProject" | "project"
  >
> = updateInput.pick({
  id: true,
  revision: true,
  previousProject: true,
  project: true,
});
export const projectAction: WorkspaceActionDefinition<
  "project",
  typeof projectInput,
  typeof moveResultSchema
> = defineWorkspaceAction({
  name: "project",
  label: "Edit project",
  permission: "trusted",
  agent: false,
  input: projectInput,
  output: moveResultSchema,
});

const takeInput: z.ZodObject<{ id: z.ZodString; project: z.ZodString }> =
  z.object({ id: z.string().min(1), project: projectValue.min(1) });
export const takeAction: WorkspaceActionDefinition<
  "take",
  typeof takeInput,
  typeof moveResultSchema
> = defineWorkspaceAction({
  name: "take",
  permission: "trusted",
  label: "Take",
  agent: false,
  input: takeInput,
  output: moveResultSchema,
});

const planInput: z.ZodObject<{
  id: z.ZodString;
  project: z.ZodString;
  revision: z.ZodString;
  commitment: z.ZodBoolean;
  dependsOn: z.ZodArray<z.ZodString>;
  milestone: z.ZodString;
}> = z.object({
  id: z.string().min(1),
  project: projectValue.min(1),
  revision: z.string().min(1),
  commitment: z.boolean(),
  dependsOn: z.array(z.string().min(1).max(500)).max(50),
  milestone: z.string().max(500),
});
export const planAction: WorkspaceActionDefinition<
  "plan",
  typeof planInput,
  typeof moveResultSchema
> = defineWorkspaceAction({
  name: "plan",
  label: "Plan my task",
  permission: "trusted",
  agent: false,
  input: planInput,
  output: moveResultSchema,
});
export type BoardAction =
  | typeof planAction
  | typeof takeAction
  | typeof projectAction
  | StepAction
  | typeof dropAction
  | typeof noteAction
  | typeof rewordAction
  | typeof trackAction
  | typeof createAction;
