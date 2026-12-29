import {
  defineEntityCatalog,
  defineAction,
  defineRead,
  workspaceActionOf,
  type ActionDefinition,
  type ReadDefinition,
  type OperatorCaller,
  type OperatorEntityCatalogDefinition,
  type OperatorRegionBlock,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import { opportunityStatusSchema } from "@brains/opportunity-pipeline";
import { z } from "@brains/utils/zod";
import {
  OPPORTUNITY_LIFECYCLE_INPUT,
  readInput,
  readOutput,
} from "./agenda-schemas";

export const agendaRead: ReadDefinition<
  "list",
  typeof readInput,
  typeof readOutput
> = defineRead({
  name: "list",
  description:
    "Read the opportunity pipeline: late or due applications, the next steps on records In or Drafting, the watch records to decide (suggestion.reason explains the brain's advice, never a saved decision or the user's reason), what waits on others after submitting, and the themes passed for before. These leave out won, lost and passed records: give q or status to find those, or any record by its words, in found. Each record has its id and status.",
  permission: "admin",
  input: readInput,
  output: readOutput,
});

export const agendaEntries: OperatorEntityCatalogDefinition =
  defineEntityCatalog({
    id: "opportunity-entries",
    label: "Opportunities and their sources",
  });

/**
 * A move that worked says nothing: the agenda shows the change. One refused
 * throws, its sentence the failure Studio shows where the move was made.
 */
const moveResultSchema: z.ZodObject<Record<never, never>> = z.object({});

/** A move on a record: the entry it moves and the status it was seen in. */
const stepInput: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  from: z.ZodOptional<typeof opportunityStatusSchema>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  from: opportunityStatusSchema.optional(),
});

type StepShape = typeof stepInput.shape;

type AgendaStep<
  TName extends string,
  TShape extends Omit<StepShape, "from"> = StepShape,
> = ActionDefinition<TName, z.ZodObject<TShape>, typeof moveResultSchema>;

const TAKES_RECORD =
  'Takes the record as { entityType: "opportunity", entityId }.';

/** A lifecycle move, as the agent takes it. */
function stepAction<const TName extends string>(
  name: TName,
  description: string,
): AgendaStep<TName> {
  return defineAction({
    name,
    description: `${description} ${TAKES_RECORD}`,
    permission: "admin",
    lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
    input: stepInput,
    output: moveResultSchema,
  });
}

export const agendaPursue: AgendaStep<"pursue"> = stepAction(
  "pursue",
  "Go for a watch record: it moves to In.",
);
export const agendaDraft: AgendaStep<"draft"> = stepAction(
  "draft",
  "Start drafting a record that is In.",
);
export const agendaBack: AgendaStep<"back"> = stepAction(
  "back",
  "Move a record In back to Watch, or one Drafting back to In.",
);
export const agendaWin: AgendaStep<"win"> = stepAction(
  "win",
  "Mark a submitted record won.",
);
export const agendaLose: AgendaStep<"lose"> = stepAction(
  "lose",
  "Mark a submitted record lost.",
);

// The value each asks for is optional here, because Studio also offers the
// move on the record's page without a form: the record rules decide.
export const agendaSubmit: AgendaStep<
  "submit",
  StepShape & { submittedAt: z.ZodOptional<z.ZodString> }
> = defineAction({
  name: "submit",
  description: `Mark a drafting record submitted, with submittedAt, the date it was sent (YYYY-MM-DD; today when not given). ${TAKES_RECORD}`,
  permission: "admin",
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  input: stepInput.extend({ submittedAt: z.string().max(40).optional() }),
  output: moveResultSchema,
});
export const agendaPass: AgendaStep<
  "pass",
  StepShape & {
    reason: z.ZodOptional<z.ZodString>;
    theme: z.ZodOptional<z.ZodString>;
  }
> = defineAction({
  name: "pass",
  description: `Pass only after the user decides and gives a reason or picks a prior theme. Otherwise ask why; never use a suggestion or the decision itself. Copy the exact entityId and from status from a fresh agenda read, not the title. ${TAKES_RECORD}`,
  permission: "admin",
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  input: stepInput.extend({
    reason: z
      .string()
      .max(2_000)
      .optional()
      .describe("The user's reason for passing, in their words."),
    /** A theme passed for before, picked as the reason or beside it. */
    theme: z.string().max(200).optional(),
  }),
  output: moveResultSchema,
});
/** The next step done: the record keeps its status and takes the next one. */
export const agendaDone: AgendaStep<
  "done",
  StepShape & { nextStep: z.ZodOptional<z.ZodString> }
> = defineAction({
  name: "done",
  description: `Record that the next step on a record In or Drafting is done, with nextStep, the one after it. ${TAKES_RECORD}`,
  permission: "admin",
  input: stepInput.extend({ nextStep: z.string().max(500).optional() }),
  output: moveResultSchema,
});
/** When a submitted record expects its answer. */
export const agendaDecideBy: AgendaStep<
  "decide-by",
  StepShape & { decisionBy: z.ZodOptional<z.ZodString> }
> = defineAction({
  name: "decide-by",
  description: `Set the expected decision date for a submitted record only when asked. Requires decisionBy as YYYY-MM-DD; cannot clear it. Never use it for a reminder or a suggested check-in. ${TAKES_RECORD}`,
  agentRequest:
    "Does the person ask to save or update an expected decision date and give the date? Accept this in any language, including when the date is in a separate sentence. They need not mention a submission, application or record name. If no specific date is given, return met=false even for “set a decision date”. A review, question, check-in, reminder or request not to change it does not count.",
  permission: "admin",
  input: stepInput.extend({ decisionBy: z.string().max(40).optional() }),
  output: moveResultSchema,
});

/** The longest text a record's page edits; a longer one is for the editor. */
export const RECORD_TEXT_LENGTH = 20_000;
/** The record's own words: its title and its text. */
export const agendaReword: AgendaStep<
  "reword",
  Omit<StepShape, "from"> & {
    wordsRevision: z.ZodString;
    title: z.ZodOptional<z.ZodString>;
    text: z.ZodOptional<z.ZodString>;
  }
> = defineAction({
  name: "reword",
  description: `Change the words of a record's title or text, never its status. List the agenda for its id, never guess it; then list again with that id as opportunity, for open.wordsRevision and its current words. Send only what changes; text replaces the whole text. ${TAKES_RECORD}`,
  agentRequest:
    "Did the user explicitly ask to change, correct or rewrite this opportunity's title or text? A question about the wording, or a suggestion they have not accepted, is not a request.",
  permission: "admin",
  input: stepInput.omit({ from: true }).extend({
    wordsRevision: z
      .string()
      .min(1)
      .describe("Copy open.wordsRevision from the record's details."),
    title: z.string().trim().min(1).max(500).optional(),
    text: z.string().max(RECORD_TEXT_LENGTH).optional(),
  }),
  output: moveResultSchema,
});

/** A Studio action, as the action definition it presents. */
type WorkspaceActionOf<T> =
  T extends ActionDefinition<infer TName, infer TInput, infer TOutput>
    ? WorkspaceActionDefinition<TName, TInput, TOutput>
    : never;

export const pursueAction: WorkspaceActionOf<typeof agendaPursue> =
  workspaceActionOf(agendaPursue, { label: "Go for it" });
export const draftAction: WorkspaceActionOf<typeof agendaDraft> =
  workspaceActionOf(agendaDraft, {
    label: "Start drafting",
  });
export const backAction: WorkspaceActionOf<typeof agendaBack> =
  workspaceActionOf(agendaBack, { label: "Back" });
export const winAction: WorkspaceActionOf<typeof agendaWin> = workspaceActionOf(
  agendaWin,
  { label: "Won" },
);
export const loseAction: WorkspaceActionOf<typeof agendaLose> =
  workspaceActionOf(agendaLose, { label: "Lost" });
export const submitAction: WorkspaceActionOf<typeof agendaSubmit> =
  workspaceActionOf(agendaSubmit, {
    label: "Submitted…",
  });
export const passAction: WorkspaceActionOf<typeof agendaPass> =
  workspaceActionOf(agendaPass, { label: "Pass…" });
export const doneAction: WorkspaceActionOf<typeof agendaDone> =
  workspaceActionOf(agendaDone, { label: "Done…" });
export const decideByAction: WorkspaceActionOf<typeof agendaDecideBy> =
  workspaceActionOf(agendaDecideBy, {
    label: "Set date…",
  });

export const rewordAction: WorkspaceActionOf<typeof agendaReword> =
  workspaceActionOf(agendaReword, { label: "Edit text" });

export const PLAIN_ACTIONS: readonly [
  typeof pursueAction,
  typeof draftAction,
  typeof backAction,
  typeof winAction,
  typeof loseAction,
] = [pursueAction, draftAction, backAction, winAction, loseAction] as const;

type AgendaAction =
  | (typeof PLAIN_ACTIONS)[number]
  | typeof submitAction
  | typeof passAction
  | typeof doneAction
  | typeof decideByAction
  | typeof rewordAction;

export type AgendaBlock = OperatorRegionBlock<AgendaAction>;
export type ListItem = Extract<AgendaBlock, { type: "list" }>["items"][number];
export type Move = NonNullable<ListItem["actions"]>[number];
export type BoardItem = Extract<
  AgendaBlock,
  { type: "matrix" }
>["cells"][number]["items"][number];
export type BoardMove = NonNullable<BoardItem["actions"]>[number];
export type Link = Extract<AgendaBlock, { type: "links" }>["items"][number];

type MoveOutcome = z.output<typeof moveResultSchema>;
type MoveInput = z.output<typeof agendaPass.input> &
  Partial<z.output<typeof agendaSubmit.input>>;

/** What the agenda does, for its page and the agent alike, as the caller. */
export interface AgendaHandlers {
  read(
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>>;
  /** Takes a declared move; the shell has checked the record's status allows it. */
  move(
    caller: OperatorCaller | null,
    action: string,
    input: MoveInput,
  ): Promise<MoveOutcome>;
  done(
    caller: OperatorCaller | null,
    input: z.output<typeof agendaDone.input>,
  ): Promise<MoveOutcome>;
  decideBy(
    caller: OperatorCaller | null,
    input: z.output<typeof agendaDecideBy.input>,
  ): Promise<MoveOutcome>;
  /** Changes a record's title or text, unless someone else did meanwhile. */
  reword(
    caller: OperatorCaller | null,
    input: z.output<typeof agendaReword.input>,
  ): Promise<MoveOutcome>;
}
