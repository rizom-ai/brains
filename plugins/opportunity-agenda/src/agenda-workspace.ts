import {
  defineEntityCatalog,
  defineStudioWorkspace,
  defineAction,
  defineRead,
  workspaceActionOf,
  type ActionDefinition,
  type ReadDefinition,
  entityLifecycleSchema,
  lifecycleStepsFrom,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type OperatorCaller,
  type OperatorRegionBlock,
  SdkError,
} from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import {
  ACT_NOW_DAYS,
  OPPORTUNITY_ENTITY_TYPE,
  opportunityKindSchema,
  opportunityMetadataSchema,
  opportunityStatusSchema,
  statusDate,
  suggestedCallSchema,
  suggestionOf,
  today,
  type OpportunityKind,
  type OpportunityMetadata,
  type OpportunityStatus,
  type StatusDate,
} from "@brains/opportunity-pipeline";
import { formatShortDate } from "@brains/utils/date";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { AgendaContext } from "./agenda-context";
import { formatAmount, parseAmount, sumAmounts } from "./amount";
import { passThemes } from "./pass-themes";
import { suggestionBasis } from "./suggestion-basis";

const OPPORTUNITY = OPPORTUNITY_ENTITY_TYPE;
const MAIL_ITEM = "mail-item";

/** A section shows this many rows until asked for all. */
const SECTION_LIMIT = 8;
/** The most records of one status the agenda reads. */
const STATUS_LIMIT = 500;
/** Pass… offers this many themes, most used first. */
const PICKABLE_THEMES = 12;
/** Catalog links accept entity ids up to this length. */
const LINKABLE_ID_LENGTH = 120;

const openStatusSchema: z.ZodEnum<{
  watch: "watch";
  in: "in";
  drafting: "drafting";
  submitted: "submitted";
}> = z.enum(["watch", "in", "drafting", "submitted"]);
type OpenStatus = z.output<typeof openStatusSchema>;

/**
 * Where an opportunity stands, and the moves between. The agenda's moves
 * follow it, the shell refuses a move the record's status does not allow,
 * and Studio draws it on the record's own page. Submitted and Pass ask for
 * the value the record rules require: the date sent, and why.
 */
const OPPORTUNITY_LIFECYCLE_INPUT = {
  entityType: OPPORTUNITY,
  initial: "watch",
  states: [
    { id: "watch", label: "Watch" },
    { id: "in", label: "In" },
    { id: "drafting", label: "Drafting" },
    { id: "submitted", label: "Submitted", tone: "warn" },
    { id: "won", label: "Won", tone: "good" },
    { id: "lost", label: "Lost", aside: true },
    { id: "passed", label: "Passed", aside: true },
  ],
  // In the order a record shows them.
  steps: [
    {
      action: "pursue",
      label: "Go for it",
      from: ["watch"],
      to: "in",
      primary: true,
    },
    {
      action: "draft",
      label: "Start drafting",
      from: ["in"],
      to: "drafting",
      primary: true,
    },
    {
      action: "submit",
      label: "Submitted…",
      from: ["drafting"],
      to: "submitted",
      primary: true,
    },
    { action: "back", label: "Back to watch", from: ["in"], to: "watch" },
    { action: "back", label: "Back to in", from: ["drafting"], to: "in" },
    { action: "win", label: "Won", from: ["submitted"], to: "won" },
    { action: "lose", label: "Lost", from: ["submitted"], to: "lost" },
    {
      action: "pass",
      label: "Pass…",
      from: ["watch", "in", "drafting"],
      to: "passed",
    },
  ],
} satisfies EntityLifecycleInput;

const OPPORTUNITY_LIFECYCLE: EntityLifecycle = entityLifecycleSchema.parse(
  OPPORTUNITY_LIFECYCLE_INPUT,
);

function statusLabel(status: OpportunityStatus): string {
  return (
    OPPORTUNITY_LIFECYCLE.states.find((state) => state.id === status)?.label ??
    status
  );
}

/** A lens narrows the agenda to a group of kinds; employment and other are under All only. */
const lensSchema: z.ZodEnum<{
  investments: "investments";
  grants: "grants";
  partners: "partners";
}> = z.enum(["investments", "grants", "partners"]);
type Lens = z.output<typeof lensSchema>;

const LENSES: readonly {
  value: Lens;
  label: string;
  kinds: readonly OpportunityKind[];
}[] = [
  { value: "investments", label: "Investments", kinds: ["investment"] },
  {
    value: "grants",
    label: "Grants & calls",
    kinds: ["grant", "call", "fellowship", "programme", "competition"],
  },
  {
    value: "partners",
    label: "Partners & clients",
    kinds: ["partnership", "client"],
  },
];

/** Which section shows all its rows, or the passed records. */
const showSchema = z.enum(["next", "decide", "waiting", "passed"]);

const toneSchema: z.ZodEnum<{ warn: "warn"; error: "error" }> = z.enum([
  "warn",
  "error",
]);

const linkSchema: z.ZodObject<{
  label: z.ZodString;
  entityType: z.ZodString;
  id: z.ZodString;
}> = z.object({
  label: z.string(),
  entityType: z.string(),
  id: z.string(),
});
type EntryLink = z.output<typeof linkSchema>;

const rowSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  status: typeof openStatusSchema;
  kind: typeof opportunityKindSchema;
  organization: z.ZodOptional<z.ZodString>;
  amount: z.ZodOptional<z.ZodString>;
  nextStep: z.ZodOptional<z.ZodString>;
  when: z.ZodOptional<
    z.ZodObject<{
      label: z.ZodString;
      tone: z.ZodOptional<typeof toneSchema>;
    }>
  >;
  from: z.ZodOptional<typeof linkSchema>;
  suggestion: z.ZodOptional<
    z.ZodObject<{ call: typeof suggestedCallSchema; reason: z.ZodString }>
  >;
}> = z.object({
  id: z.string(),
  title: z.string(),
  status: openStatusSchema,
  kind: opportunityKindSchema,
  organization: z.string().optional(),
  amount: z.string().optional(),
  nextStep: z.string().optional(),
  /** The date that matters for its status, as the row says it. */
  when: z.object({ label: z.string(), tone: toneSchema.optional() }).optional(),
  /** The mail it came from. */
  from: linkSchema.optional(),
  /** The brain's prepared call, while it is to decide and still current. */
  suggestion: z
    .object({ call: suggestedCallSchema, reason: z.string() })
    .optional(),
});
type AgendaRow = z.output<typeof rowSchema>;

const sectionSchema: z.ZodObject<{
  total: z.ZodNumber;
  rows: z.ZodArray<typeof rowSchema>;
}> = z.object({
  total: z.number(),
  rows: z.array(rowSchema),
});

const factSchema = z.object({
  label: z.string(),
  value: z.string(),
  tone: toneSchema.optional(),
});

const focusSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Why it may fit: the prepared one, else the record's body. */
  body: z.string().optional(),
  /** The brain's prepared call and its reason. */
  suggestion: z
    .object({ call: suggestedCallSchema, reason: z.string() })
    .optional(),
  facts: z.array(factSchema),
  linked: z.array(linkSchema),
  /** Entries on other brains, or of types this brain does not hold. */
  elsewhere: z.array(z.string()),
  url: z.string().optional(),
});
type Focus = z.output<typeof focusSchema>;

/** Where the triage walk stands: on a record, past the last, or with nothing to walk. */
const triageSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("record"),
    record: focusSchema,
    position: z.number(),
    total: z.number(),
    /** The record Skip goes to; none past the last. */
    skipTo: z.string().optional(),
  }),
  z.object({
    state: z.literal("end"),
    remaining: z.number(),
    first: z.string(),
  }),
  z.object({ state: z.literal("empty") }),
]);
type Triage = z.output<typeof triageSchema>;

const passedSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  metadata: z.ZodArray<z.ZodString>;
  reason: z.ZodString;
}> = z.object({
  id: z.string(),
  title: z.string(),
  metadata: z.array(z.string()),
  reason: z.string(),
});

const dataSchema = z.object({
  /** Today, the date sent a Submitted move offers. */
  today: z.string(),
  lens: lensSchema.optional(),
  show: showSchema.optional(),
  lensCounts: z.array(z.object({ value: lensSchema, count: z.number() })),
  actNow: z.object({ rows: z.array(rowSchema), late: z.boolean() }),
  next: sectionSchema,
  decide: sectionSchema.extend({
    /** Where the triage walk starts: the newest watch record. */
    walkStart: z.string().optional(),
  }),
  waiting: sectionSchema.extend({ undated: z.number() }),
  passed: z.array(passedSchema),
  triage: triageSchema.optional(),
  overview: z.object({
    counts: z.array(
      z.object({ status: opportunityStatusSchema, count: z.number() }),
    ),
    lost: z.number(),
    passed: z.number(),
    pursuing: z.string(),
    out: z.string(),
    missing: z.number(),
    unclear: z.number(),
    pursued: z.number(),
    undatedPursued: z.number(),
    /** The passed records' themes, most used first, and how many have none yet. */
    themes: z.array(z.object({ theme: z.string(), count: z.number() })),
    ungrouped: z.number(),
  }),
  /** The themes Pass… offers, most used first. */
  themes: z.array(z.string()),
});
type AgendaData = z.output<typeof dataSchema>;

/** The lens, the section shown in full and the triage walk live in the URL. */
const agendaQuerySchema = z.object({
  lens: z.string().optional(),
  show: z.string().optional(),
  triage: z.string().optional(),
});

const readInput: z.ZodObject<{
  lens: z.ZodOptional<typeof lensSchema>;
  show: z.ZodOptional<
    z.ZodEnum<{ next: "next"; decide: "decide"; waiting: "waiting" }>
  >;
}> = z.object({
  lens: lensSchema
    .optional()
    .describe("Only investments, grants and calls, or partners and clients."),
  show: z
    .enum(["next", "decide", "waiting"])
    .optional()
    .describe("The section to list in full; the others show their first rows."),
});
const readOutput: z.ZodObject<{
  today: z.ZodString;
  actNow: z.ZodObject<{
    rows: z.ZodArray<typeof rowSchema>;
    late: z.ZodBoolean;
  }>;
  next: typeof sectionSchema;
  decide: typeof sectionSchema;
  waiting: typeof sectionSchema;
  passed: z.ZodArray<typeof passedSchema>;
  themes: z.ZodArray<z.ZodString>;
}> = z.object({
  today: z.string(),
  actNow: z.object({ rows: z.array(rowSchema), late: z.boolean() }),
  next: sectionSchema,
  decide: sectionSchema,
  waiting: sectionSchema,
  passed: z.array(passedSchema),
  /** The themes passed for before, most used first. */
  themes: z.array(z.string()),
});
export const agendaRead: ReadDefinition<
  "list",
  typeof readInput,
  typeof readOutput
> = defineRead({
  name: "list",
  description:
    "Read the opportunity agenda: what to act on now (late or due), the next steps on records In or Drafting, the watch records to decide (each with the brain's suggested call), what waits on others after submitting, what was passed, and the themes passed for before. Each record has its id and status. Move records with opportunity-agenda_act.",
  permission: "admin",
  input: readInput,
  output: readOutput,
});

const agendaEntries = defineEntityCatalog({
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
  TShape extends StepShape = StepShape,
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
  description: `Pass on a record not yet submitted. It needs a reason, or a theme passed for before (opportunity-agenda_list's themes), or both. ${TAKES_RECORD}`,
  permission: "admin",
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  input: stepInput.extend({
    reason: z.string().max(2_000).optional(),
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
  description: `Set when a submitted record expects its answer, decisionBy as YYYY-MM-DD. ${TAKES_RECORD}`,
  permission: "admin",
  input: stepInput.extend({ decisionBy: z.string().max(40).optional() }),
  output: moveResultSchema,
});

const pursueAction = workspaceActionOf(agendaPursue, { label: "Go for it" });
const draftAction = workspaceActionOf(agendaDraft, {
  label: "Start drafting",
});
const backAction = workspaceActionOf(agendaBack, { label: "Back" });
const winAction = workspaceActionOf(agendaWin, { label: "Won" });
const loseAction = workspaceActionOf(agendaLose, { label: "Lost" });
const submitAction = workspaceActionOf(agendaSubmit, {
  label: "Submitted…",
});
const passAction = workspaceActionOf(agendaPass, { label: "Pass…" });
const doneAction = workspaceActionOf(agendaDone, { label: "Done…" });
const decideByAction = workspaceActionOf(agendaDecideBy, {
  label: "Set date…",
});

const PLAIN_ACTIONS = [
  pursueAction,
  draftAction,
  backAction,
  winAction,
  loseAction,
] as const;

type AgendaAction =
  | (typeof PLAIN_ACTIONS)[number]
  | typeof submitAction
  | typeof passAction
  | typeof doneAction
  | typeof decideByAction;

type AgendaBlock = OperatorRegionBlock<AgendaAction>;
type ListItem = Extract<AgendaBlock, { type: "list" }>["items"][number];
type Move = NonNullable<ListItem["actions"]>[number];
type Link = Extract<AgendaBlock, { type: "links" }>["items"][number];

function stepOf(
  id: string,
  status: OpportunityStatus,
): {
  entityType: string;
  entityId: string;
  from: OpportunityStatus;
} {
  return { entityType: OPPORTUNITY, entityId: id, from: status };
}

/** Pass…: why, with the themes passed for before as quick picks when there are any. */
function passMove(
  id: string,
  status: OpportunityStatus,
  label: string,
  themes: readonly string[],
): Move {
  return {
    action: passAction,
    label,
    destructive: true,
    // With no theme to pick, the field has none to offer.
    input: {
      ...stepOf(id, status),
      ...(themes.length > 0 ? {} : { theme: "" }),
    },
    form: {
      presentation: "disclosure",
      submitLabel: "Pass",
      fields: {
        ...(themes.length > 0
          ? {
              theme: {
                label: "A reason passed for before",
                control: "select" as const,
                options: themes.map((theme) => ({
                  value: theme,
                  label: theme,
                })),
              },
            }
          : {}),
        reason: {
          label: themes.length > 0 ? "Or say why" : "Why pass?",
          control: "textarea",
          hint: "A later search finds this reason before anyone adds the opportunity again.",
          // With nothing to pick, the reason must be written.
          ...(themes.length > 0 ? {} : { required: true as const }),
        },
      },
    },
  };
}

/** The moves open from the record's status, as the lifecycle declares them. */
function lifecycleMoves(
  id: string,
  status: OpportunityStatus,
  day: string,
  themes: readonly string[],
): Move[] {
  const input = stepOf(id, status);
  return lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, status).flatMap(
    (step): Move[] => {
      const { label } = step;
      switch (step.action) {
        case submitAction.name:
          return [
            {
              action: submitAction,
              label,
              input: { ...input, submittedAt: day },
              form: {
                presentation: "disclosure",
                submitLabel: "Mark submitted",
                fields: {
                  submittedAt: {
                    label: "Date sent",
                    control: "text",
                    hint: "YYYY-MM-DD. A submitted opportunity keeps the date it went out.",
                  },
                },
              },
            },
          ];
        case passAction.name:
          return [passMove(id, status, label, themes)];
        case pursueAction.name:
          return [{ action: pursueAction, label, input }];
        case draftAction.name:
          return [{ action: draftAction, label, input }];
        case backAction.name:
          return [{ action: backAction, label, input }];
        case winAction.name:
          return [{ action: winAction, label, input }];
        case loseAction.name:
          return [{ action: loseAction, label, input }];
        default:
          return [];
      }
    },
  );
}

function doneMove(id: string, status: OpportunityStatus): Move {
  return {
    action: doneAction,
    label: "Done…",
    input: stepOf(id, status),
    form: {
      presentation: "disclosure",
      submitLabel: "Save next step",
      fields: {
        nextStep: {
          label: "What comes next?",
          control: "text",
          required: true,
          hint: "One line. It replaces the step you just did.",
        },
      },
    },
  };
}

function decideByMove(id: string): Move {
  return {
    action: decideByAction,
    label: "Set date…",
    input: stepOf(id, "submitted"),
    form: {
      presentation: "disclosure",
      submitLabel: "Set date",
      fields: {
        decisionBy: {
          label: "Decision expected by",
          control: "text",
          required: true,
          hint: "YYYY-MM-DD, as they told you.",
        },
      },
    },
  };
}

/** The one move a row leads with, for its status. */
function primaryMove(
  row: AgendaRow,
  day: string,
  themes: readonly string[],
): Move | undefined {
  switch (row.status) {
    case "in":
      return doneMove(row.id, row.status);
    case "submitted":
      return decideByMove(row.id);
    case "watch":
    case "drafting":
      return lifecycleMoves(row.id, row.status, day, themes)[0];
  }
}

interface CatalogLink {
  label: string;
  target: { catalog: typeof agendaEntries; entityType: string; id: string };
}

function catalogLink(link: EntryLink): CatalogLink[] {
  return link.id.length <= LINKABLE_ID_LENGTH
    ? [
        {
          label: link.label,
          target: {
            catalog: agendaEntries,
            entityType: link.entityType,
            id: link.id,
          },
        },
      ]
    : [];
}

function editorLink(id: string, label: string): CatalogLink[] {
  return catalogLink({ label, entityType: OPPORTUNITY, id });
}

function queryLink(
  label: string,
  query: Readonly<Record<string, string | null>>,
): Link {
  return { label, target: { query } };
}

/** The record a row stands for, after the next step that leads it. */
function rowMetadata(row: AgendaRow, led: boolean): string[] {
  return [
    led ? row.title : "",
    row.kind,
    row.organization ?? "",
    row.amount ?? "",
    row.status === "drafting" ? "drafting" : "",
  ].filter((segment) => segment.length > 0);
}

/** "Suggested: go for it", toned as the call it makes. */
function suggestionBadge(suggestion: NonNullable<AgendaRow["suggestion"]>): {
  label: string;
  tone: "good" | "error";
} {
  return suggestion.call === "go"
    ? { label: "Suggested: go for it", tone: "good" }
    : { label: "Suggested: pass", tone: "error" };
}

/** A row led by its next step, or its title without one. */
function rowItem(
  row: AgendaRow,
  options: { leadBy: "next-step" | "title"; moves: Move[]; lead: number },
): ListItem {
  const led = options.leadBy === "next-step" && row.nextStep !== undefined;
  const badges = [
    ...(row.when
      ? [
          {
            label: row.when.label,
            ...(row.when.tone ? { tone: row.when.tone } : {}),
          },
        ]
      : []),
    ...(row.suggestion ? [suggestionBadge(row.suggestion)] : []),
  ];
  return {
    id: row.id,
    title: led && row.nextStep ? row.nextStep : row.title,
    metadata: rowMetadata(row, led),
    ...(row.suggestion ? { description: row.suggestion.reason } : {}),
    ...(badges.length > 0
      ? {
          badges,
          // The date and the call are the row's facts: under its copy, not
          // beside its moves.
          badgePlacement: "copy" as const,
        }
      : {}),
    // Open last: the quietest thing on the row.
    links: [
      ...(row.from ? catalogLink(row.from) : []),
      ...editorLink(row.id, "Open"),
    ],
    ...(options.moves.length > 0
      ? {
          actions: options.moves,
          leadActions: Math.min(options.lead, options.moves.length),
          actionsLabel: "More",
        }
      : {}),
  };
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function sectionCard(input: {
  id: string;
  label: string;
  total: number;
  why: string;
  empty: string;
  items: ListItem[];
  links: Link[];
}): AgendaBlock {
  return {
    type: "card",
    id: input.id,
    label: input.label,
    presentation: "section",
    metadata: [String(input.total), input.why],
    blocks: [
      {
        type: "list",
        id: `${input.id}-rows`,
        empty: input.empty,
        items: input.items,
      },
      ...(input.links.length > 0
        ? [
            {
              type: "links" as const,
              id: `${input.id}-more`,
              items: input.links,
            },
          ]
        : []),
    ],
  };
}

/** "Show all N", or "Show fewer" while the section shows all. */
function moreLinks(
  key: z.output<typeof showSchema>,
  total: number,
  shown: AgendaData["show"],
): Link[] {
  if (shown === key) return [queryLink("Show fewer", { show: null })];
  return total > SECTION_LIMIT
    ? [queryLink(`Show all ${total}`, { show: key })]
    : [];
}

function sections(data: AgendaData): AgendaBlock[] {
  const reasons = data.themes;
  const actNow = sectionCard({
    id: "act-now",
    label: "Act now",
    total: data.actNow.rows.length,
    why: `late, or due within ${ACT_NOW_DAYS} days`,
    empty: `Nothing late or due in the next ${ACT_NOW_DAYS} days, and no decision overdue.`,
    items: data.actNow.rows.map((row) => {
      const primary = primaryMove(row, data.today, reasons);
      const rest =
        row.status === "submitted"
          ? lifecycleMoves(row.id, row.status, data.today, reasons)
          : lifecycleMoves(row.id, row.status, data.today, reasons).filter(
              (move) => move.action !== primary?.action,
            );
      return {
        ...rowItem(row, {
          leadBy: "next-step",
          moves: [...(primary ? [primary] : []), ...rest],
          lead: 1,
        }),
        ...(row.when?.tone ? { tone: row.when.tone } : {}),
      };
    }),
    links: [],
  });
  const next = sectionCard({
    id: "next-steps",
    label: "Next steps",
    total: data.next.total,
    why: "what you said you'd do, soonest deadline first, then largest",
    empty: "No next steps: nothing is in or drafting.",
    items: data.next.rows.map((row) =>
      rowItem(row, {
        leadBy: "next-step",
        moves: [
          doneMove(row.id, row.status),
          ...lifecycleMoves(row.id, row.status, data.today, reasons),
        ],
        lead: 1,
      }),
    ),
    links: moreLinks("next", data.next.total, data.show),
  });
  const decide = sectionCard({
    id: "decide",
    label: "Decide",
    total: data.decide.total,
    why: "seen, not yet decided; newest first",
    empty: "Nothing to decide: every lead has a call.",
    items: data.decide.rows.map((row) =>
      rowItem(row, {
        leadBy: "title",
        moves: lifecycleMoves(row.id, row.status, data.today, reasons),
        lead: 2,
      }),
    ),
    links: [
      ...moreLinks("decide", data.decide.total, data.show),
      ...(data.decide.walkStart
        ? [queryLink("Start triage", { triage: data.decide.walkStart })]
        : []),
    ],
  });
  const waiting = sectionCard({
    id: "waiting",
    label: "Waiting on others",
    total: data.waiting.total,
    why:
      data.waiting.undated > 0
        ? `submitted; ${count(data.waiting.undated, "has", "have")} no decision date`
        : "submitted, earliest decision first",
    empty: "Nothing waiting on others.",
    items: data.waiting.rows.map((row) =>
      rowItem(row, {
        leadBy: "title",
        moves: [
          decideByMove(row.id),
          ...lifecycleMoves(row.id, row.status, data.today, reasons),
        ],
        lead: 1,
      }),
    ),
    links: moreLinks("waiting", data.waiting.total, data.show),
  });
  return [
    actNow,
    next,
    decide,
    waiting,
    ...(data.show === "passed" ? [passedCard(data)] : []),
  ];
}

function passedCard(data: AgendaData): AgendaBlock {
  return {
    type: "card",
    id: "passed",
    label: "Passed",
    presentation: "section",
    metadata: [String(data.passed.length), "what you decided against, and why"],
    blocks: [
      {
        type: "list",
        id: "passed-rows",
        empty: "Nothing passed.",
        items: data.passed.map((record) => ({
          id: record.id,
          title: record.title,
          metadata: record.metadata,
          description: record.reason,
          // The title opens it: a passed record has nothing else to do.
          ...editorLink(record.id, "Open").map(({ target }) => ({
            link: target,
          }))[0],
        })),
      },
      {
        type: "links",
        id: "passed-more",
        items: [queryLink("Hide passed records", { show: null })],
      },
    ],
  };
}

/** The open record's panels in the walk: why it fits, its facts, what it links, the call. */
function triageCard(triage: Triage, data: AgendaData): AgendaBlock {
  const back = queryLink("Back to the agenda", { triage: null });
  if (triage.state === "empty") {
    return {
      type: "card",
      id: "triage",
      label: "Nothing left to decide",
      presentation: "feature",
      blocks: [
        {
          type: "text",
          id: "triage-done",
          text: "Every lead has a call. New ones land in Decide.",
        },
        { type: "links", id: "triage-links", items: [back] },
      ],
    };
  }
  if (triage.state === "end") {
    return {
      type: "card",
      id: "triage",
      label: "End of the walk",
      presentation: "feature",
      metadata: [`${triage.remaining} still to decide`],
      blocks: [
        {
          type: "links",
          id: "triage-links",
          items: [queryLink("Start again", { triage: triage.first }), back],
        },
      ],
    };
  }
  const { record } = triage;
  const linked = [
    ...record.linked.flatMap(catalogLink),
    ...(record.url
      ? [{ label: "Web page", target: { external: record.url } }]
      : []),
  ];
  return {
    type: "card",
    id: "triage",
    label: record.title,
    presentation: "feature",
    metadata: [`Decide · ${triage.position} of ${triage.total}`],
    blocks: [
      ...(record.body
        ? [
            {
              type: "text" as const,
              id: "triage-body",
              label: "Why it may fit",
              text: record.body,
            },
          ]
        : []),
      { type: "key-values", id: "triage-facts", items: record.facts },
      ...(record.suggestion
        ? [
            {
              type: "notice" as const,
              id: "triage-suggestion",
              title: `Suggested call: ${record.suggestion.call === "go" ? "go for it" : "pass"}`,
              text: record.suggestion.reason,
              tone: suggestionBadge(record.suggestion).tone,
            },
          ]
        : []),
      ...(linked.length > 0
        ? [{ type: "links" as const, id: "triage-linked", items: linked }]
        : []),
      ...(record.elsewhere.length > 0
        ? [
            {
              type: "text" as const,
              id: "triage-elsewhere",
              label: "Linked elsewhere",
              text: record.elsewhere.join("\n"),
            },
          ]
        : []),
      {
        type: "actions",
        id: "triage-call",
        items: lifecycleMoves(record.id, "watch", data.today, data.themes),
      },
      {
        type: "links",
        id: "triage-links",
        items: [
          queryLink("Skip for now", { triage: triage.skipTo ?? null }),
          ...editorLink(record.id, "Open in editor"),
          queryLink("Leave triage", { triage: null }),
        ],
      },
    ],
  };
}

const REACH: readonly { status: OpportunityStatus; label: string }[] = [
  { status: "watch", label: "Watch" },
  { status: "in", label: "In" },
  { status: "drafting", label: "Drafting" },
  { status: "submitted", label: "Submitted" },
  { status: "won", label: "Won" },
];

/** How far records get, what is in play, and why records were passed. */
function overviewBlocks(data: AgendaData): AgendaBlock[] {
  const { overview } = data;
  const max = Math.max(1, ...overview.counts.map(({ count: n }) => n));
  return [
    {
      type: "card",
      id: "reach",
      label: "How far records get",
      metadata: [`${overview.lost} lost · ${overview.passed} passed`],
      blocks: [
        {
          type: "meters",
          id: "reach-counts",
          items: overview.counts.map(({ status, count: n }) => ({
            id: status,
            label: statusLabel(status),
            value: n,
            max,
          })),
        },
      ],
    },
    {
      type: "card",
      id: "in-play",
      label: "In play",
      blocks: [
        {
          type: "key-values",
          id: "in-play-sums",
          items: [
            { label: "Pursuing (in)", value: overview.pursuing },
            { label: "Out for decision", value: overview.out },
            { label: "Without an amount", value: overview.missing },
            { label: "Without a clear amount", value: overview.unclear },
            {
              label: "Without a deadline",
              value: `${overview.undatedPursued} of ${overview.pursued}`,
              ...(overview.undatedPursued > 0 ? { tone: "warn" as const } : {}),
            },
          ],
        },
      ],
    },
    {
      type: "card",
      id: "pass-reasons",
      label: "Why we passed",
      blocks: [
        {
          type: "list",
          id: "pass-reasons-rows",
          presentation: "ranked",
          empty: "Nothing passed yet.",
          items: [
            ...overview.themes.map(({ theme, count: n }, index) => ({
              id: `theme-${index + 1}`,
              title: theme,
              count: n,
            })),
            ...(overview.ungrouped > 0
              ? [
                  {
                    id: "not-grouped",
                    title: "Not grouped yet",
                    count: overview.ungrouped,
                  },
                ]
              : []),
          ],
        },
        ...(overview.passed > 0 && data.show !== "passed"
          ? [
              {
                type: "links" as const,
                id: "pass-reasons-more",
                items: [
                  queryLink(
                    `Show the ${count(overview.passed, "passed record", "passed records")}`,
                    { show: "passed" },
                  ),
                ],
              },
            ]
          : []),
      ],
    },
    {
      type: "links",
      id: "add",
      items: [
        {
          label: "Add an opportunity in chat",
          target: {
            launch: {
              target: "ask-in-chat" as const,
              question: "Add an opportunity: ",
            },
          },
        },
      ],
    },
  ];
}

/** "3 to act on now · 25 next steps · 29 to decide"; zero parts drop, only act-now is toned. */
function headFacts(
  data: AgendaData,
): { label: string; tone?: "warn" | "error" }[] {
  const now = data.actNow.rows.length;
  return [
    ...(now > 0
      ? [
          {
            label: `${now} to act on now`,
            tone: data.actNow.late ? ("error" as const) : ("warn" as const),
          },
        ]
      : []),
    ...(data.next.total > 0
      ? [{ label: count(data.next.total, "next step", "next steps") }]
      : []),
    ...(data.decide.total > 0
      ? [{ label: `${data.decide.total} to decide` }]
      : []),
  ];
}

const opportunityAgenda = defineStudioWorkspace({
  id: "opportunities",
  label: "Opportunities",
  description:
    "What to act on now, next steps, what to decide and what waits on others.",
  // Beside the action board, which shares the priority and sorts first by id.
  priority: 15,
  permission: "admin",
  section: "home",
  entityCatalog: agendaEntries,
  query: agendaQuerySchema,
  data: dataSchema,
  actions: [
    ...PLAIN_ACTIONS,
    submitAction,
    passAction,
    doneAction,
    decideByAction,
  ],
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  // The agent reads and moves records through opportunity-agenda_list and _act.
  agent: false,
  view: ({ data }) => {
    const facts = headFacts(data);
    return {
      title: "Opportunities",
      ...(facts.length > 0 ? { facts } : {}),
      // The lens as a switch in the head, beside the title.
      headQuery: {
        key: "lens",
        label: "Lens",
        allLabel: "All",
        allFirst: true,
        ...(data.lens ? { value: data.lens } : {}),
        options: LENSES.map(({ value, label }) => ({
          value,
          label,
          count:
            data.lensCounts.find((candidate) => candidate.value === value)
              ?.count ?? 0,
        })),
      },
      blocks: [
        {
          type: "columns" as const,
          id: "agenda",
          primary: data.triage
            ? [triageCard(data.triage, data)]
            : sections(data),
          aside: overviewBlocks(data),
        },
      ],
    };
  },
});

export const OPPORTUNITY_AGENDA_WORKSPACE_ID =
  "opportunity-agenda:opportunities";

export interface OpportunityAgendaDeps {
  now?: () => Date;
}

interface Record_ {
  id: string;
  content: string;
  metadata: OpportunityMetadata;
  created: string;
  updated: string;
}

/** The record's metadata as the rules read it; a record that breaks them stays off the agenda. */
function asRecord(entity: {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  created: string;
  updated: string;
}): Record_[] {
  const metadata = opportunityMetadataSchema.safeParse(entity.metadata);
  return metadata.success
    ? [
        {
          id: entity.id,
          content: entity.content,
          metadata: metadata.data,
          created: entity.created,
          updated: entity.updated,
        },
      ]
    : [];
}

/** "in 7 days", "today", "3 days late": how far the date is, when it matters. */
function distance(date: StatusDate): string {
  const days = date.days ?? 0;
  const plural = (n: number): string => `${n} day${n === 1 ? "" : "s"}`;
  if (date.overdue) return ` · ${plural(-days)} late`;
  if (!date.soon) return "";
  return days === 0 ? " · today" : ` · in ${plural(days)}`;
}

/** The date a row shows, toned when late or soon; none when there is none to show. */
function rowWhen(
  date: StatusDate,
): { label: string; tone?: "warn" | "error" } | undefined {
  if (date.date === undefined) {
    // A decision with no date is one to chase.
    return date.field === "decisionBy"
      ? { label: "no decision date: ask when they decide", tone: "warn" }
      : undefined;
  }
  const prefix = date.field === "deadline" ? "deadline" : "decision by";
  const tone = date.overdue
    ? ("error" as const)
    : date.soon && date.field === "deadline"
      ? ("warn" as const)
      : undefined;
  return {
    label: `${prefix} ${formatShortDate(date.date)}${date.field === "deadline" || date.overdue ? distance(date) : ""}`,
    ...(tone ? { tone } : {}),
  };
}

function longDate(day: string): string {
  return `${formatShortDate(day)} ${day.slice(0, 4)}`;
}

/** Local entries of a type this brain holds; the rest are only named. */
function localEntry(
  written: string,
  types: ReadonlySet<string>,
): { type: string; id: string } | undefined {
  const address = parseEntryAddress(written);
  return address && address.brain === undefined && types.has(address.type)
    ? { type: address.type, id: address.id }
    : undefined;
}

interface Dated {
  record: Record_;
  status: OpenStatus;
  date: StatusDate;
}

/** Soonest first, undated last. */
function byDate(a: Dated, b: Dated): number {
  if (a.date.date === undefined) return b.date.date === undefined ? 0 : 1;
  if (b.date.date === undefined) return -1;
  return a.date.date.localeCompare(b.date.date);
}

function byTitle(a: Dated, b: Dated): number {
  return a.record.metadata.title.localeCompare(b.record.metadata.title);
}

/** The largest sum first; an amount that is no sum after every one that is. */
function byAmount(a: Dated, b: Dated): number {
  const value = (entry: Dated): number => {
    const amount = entry.record.metadata.amount;
    return (
      (amount === undefined ? undefined : parseAmount(amount))?.value ?? -1
    );
  };
  return value(b) - value(a);
}

/** Newest first, as the walk takes them. */
function byNewest(a: Record_, b: Record_): number {
  return b.created.localeCompare(a.created) || a.id.localeCompare(b.id);
}

function sumsOf(amounts: readonly (string | undefined)[]): string {
  const { sums } = sumAmounts(amounts);
  return sums.length > 0 ? sums.map(formatAmount).join(" + ") : "none";
}

/** A record's prepared call, when it was prepared from what the record says now. */
function currentSuggestion(record: Record_): {
  suggestion?: { call: "go" | "pass"; reason: string; fit: string };
} {
  const suggestion = suggestionOf(record.metadata);
  if (!suggestion) return {};
  const basis = suggestionBasis({
    content: record.content,
    metadata: record.metadata,
  });
  return suggestion.suggestionBasis === basis
    ? {
        suggestion: {
          call: suggestion.suggestedCall,
          reason: suggestion.suggestedReason,
          fit: suggestion.suggestedFit,
        },
      }
    : {};
}

/** The call and reason a row shows, when its suggestion is current. */
function rowSuggestion(record: Record_): {
  suggestion?: { call: "go" | "pass"; reason: string };
} {
  const { suggestion } = currentSuggestion(record);
  return suggestion
    ? { suggestion: { call: suggestion.call, reason: suggestion.reason } }
    : {};
}

/** Registers the opportunity agenda; a no-op where Studio does not run. */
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
}

/** The agenda's reads and writes over the brain's records. */
export function createAgendaHandlers(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): AgendaHandlers {
  const { read, move, done, decideBy } = agendaOf(context, deps);
  return { read, move, done, decideBy };
}

/** Registers the agenda in Studio; a no-op where Studio does not run. */
export async function registerOpportunityAgenda(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): Promise<string | undefined> {
  const { load, move, done, decideBy } = agendaOf(context, deps);
  const service = context.entityService;
  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: opportunityAgenda,
      bind: (bindingContext) =>
        opportunityAgenda.bind(bindingContext, {
          // A record links to its mail, notes and documents, whatever their type.
          listEntityTypes: () => service.getEntityTypes(),
          load: ({ caller, query }) =>
            load(caller, query.get(agendaQuerySchema)),
          actions: [
            ...PLAIN_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                move(caller, action.name, input),
              ),
            ),
            submitAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, submitAction.name, input),
            ),
            passAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, passAction.name, input),
            ),
            doneAction.bind(bindingContext, ({ caller, input }) =>
              done(caller, input),
            ),
            decideByAction.bind(bindingContext, ({ caller, input }) =>
              decideBy(caller, input),
            ),
          ],
        }),
    }),
  );
}

function agendaOf(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): AgendaHandlers & {
  load(
    caller: OperatorCaller | null,
    asked: z.output<typeof agendaQuerySchema>,
  ): Promise<AgendaData>;
} {
  const now = (): Date => deps.now?.() ?? new Date();
  const service = context.entityService;
  type Scope = ReturnType<typeof permissionToVisibilityScope>;

  /** A mail item's title, as email intake writes it; none when it is gone. */
  const mailTitle = async (
    id: string,
    visibilityScope: Scope,
  ): Promise<string | undefined> => {
    const mail = await service.getEntity({
      entityType: MAIL_ITEM,
      id,
      visibilityScope,
    });
    const title = mail?.metadata["title"];
    return typeof title === "string" && title.length > 0 ? title : undefined;
  };

  /** The mail a record came from: its title, or how many when several. */
  const fromMail = async (
    sources: readonly string[],
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<EntryLink | undefined> => {
    const mails = sources
      .flatMap((source) => {
        const entry = localEntry(source, types);
        return entry ? [entry] : [];
      })
      .filter((entry) => entry.type === MAIL_ITEM);
    const [first] = mails;
    if (!first) return undefined;
    if (mails.length > 1) {
      return {
        label: `from ${mails.length} emails`,
        entityType: MAIL_ITEM,
        id: first.id,
      };
    }
    const title = await mailTitle(first.id, visibilityScope);
    return title
      ? { label: `from ${title}`, entityType: MAIL_ITEM, id: first.id }
      : undefined;
  };

  const row = async (
    entry: Dated,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<AgendaRow> => {
    const { metadata } = entry.record;
    const from = await fromMail(metadata.sources, types, visibilityScope);
    const when = rowWhen(entry.date);
    return {
      id: entry.record.id,
      title: metadata.title,
      status: entry.status,
      kind: metadata.kind,
      ...(metadata.organization ? { organization: metadata.organization } : {}),
      ...(metadata.amount ? { amount: metadata.amount } : {}),
      ...(metadata.nextStep ? { nextStep: metadata.nextStep } : {}),
      ...(when ? { when } : {}),
      ...(from ? { from } : {}),
    };
  };

  const focus = async (
    record: Record_,
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Focus> => {
    const { metadata } = record;
    const date = statusDate(metadata, day, ACT_NOW_DAYS);
    const addresses = [...metadata.sources, ...metadata.applications];
    const linked = await Promise.all(
      addresses.flatMap((written) => {
        const entry = localEntry(written, types);
        if (!entry) return [];
        return [
          (async (): Promise<EntryLink> => ({
            label:
              (entry.type === MAIL_ITEM
                ? await mailTitle(entry.id, visibilityScope)
                : undefined) ?? written,
            entityType: entry.type,
            id: entry.id,
          }))(),
        ];
      }),
    );
    const body = markdownBody(record.content, { trim: true });
    const tone: "warn" | "error" | undefined = date?.overdue
      ? "error"
      : date?.soon
        ? "warn"
        : undefined;
    const facts: Focus["facts"] = [
      { label: "Kind", value: capitalize(metadata.kind) },
      ...(metadata.organization
        ? [{ label: "Organization", value: metadata.organization }]
        : []),
      ...(metadata.amount ? [{ label: "Amount", value: metadata.amount }] : []),
      ...(date?.date
        ? [
            {
              label: "Deadline",
              value: `${longDate(date.date)}${distance(date)}`,
              ...(tone ? { tone } : {}),
            },
          ]
        : [{ label: "Deadline", value: "none written" }]),
      ...(metadata.url ? [{ label: "URL", value: metadata.url }] : []),
    ];
    const { suggestion } = currentSuggestion(record);
    const why = suggestion?.fit ?? body;
    return {
      id: record.id,
      title: metadata.title,
      ...(why.length > 0 ? { body: why } : {}),
      ...(suggestion
        ? { suggestion: { call: suggestion.call, reason: suggestion.reason } }
        : {}),
      facts,
      linked,
      elsewhere: addresses.filter((written) => !localEntry(written, types)),
      ...(metadata.url ? { url: metadata.url } : {}),
    };
  };

  const list = async (
    status: OpportunityStatus,
    visibilityScope: Scope,
  ): Promise<Record_[]> =>
    (
      await service.listEntities({
        entityType: OPPORTUNITY,
        options: {
          filter: { metadata: { status }, visibilityScope },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: STATUS_LIMIT,
        },
      })
    ).flatMap(asRecord);

  /** Where the walk stands for the record asked: it, the one after it once decided, or the end. */
  const walk = async (
    asked: string,
    watch: readonly Record_[],
    all: readonly Record_[],
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Triage> => {
    const [first] = watch;
    if (!first) return { state: "empty" };
    const index = watch.findIndex((record) => record.id === asked);
    const was = all.find((record) => record.id === asked);
    // Decided since: the walk goes on with the next older one.
    const at =
      index >= 0
        ? index
        : was
          ? watch.findIndex((record) => byNewest(was, record) < 0)
          : 0;
    const current = watch[at];
    if (at < 0 || !current) {
      return { state: "end", remaining: watch.length, first: first.id };
    }
    const after = watch[at + 1];
    return {
      state: "record",
      record: await focus(current, day, types, visibilityScope),
      position: at + 1,
      total: watch.length,
      ...(after ? { skipTo: after.id } : {}),
    };
  };

  const load = async (
    caller: OperatorCaller | null,
    asked: z.output<typeof agendaQuerySchema>,
  ): Promise<AgendaData> => {
    if (!caller) throw new Error("The agenda requires a signed-in admin");
    const visibilityScope = permissionToVisibilityScope(caller.permission);
    const day = today(now());
    const types = new Set(service.getEntityTypes());
    const all = (
      await Promise.all(
        opportunityStatusSchema.options.map((status) =>
          list(status, visibilityScope),
        ),
      )
    ).flat();
    const lens = lensSchema.safeParse(asked.lens);
    const show = showSchema.safeParse(asked.show);
    const kindsOf = (value: Lens): readonly OpportunityKind[] =>
      LENSES.find((candidate) => candidate.value === value)?.kinds ?? [];
    const records = lens.success
      ? all.filter((record) =>
          kindsOf(lens.data).includes(record.metadata.kind),
        )
      : all;
    const dated = (from: readonly Record_[]): Dated[] =>
      from.flatMap((record) => {
        const status = openStatusSchema.safeParse(record.metadata.status);
        const date = statusDate(record.metadata, day, ACT_NOW_DAYS);
        return status.success && date
          ? [{ record, status: status.data, date }]
          : [];
      });
    const open = dated(records);
    const isActNow = (entry: Dated): boolean =>
      entry.date.overdue || (entry.status !== "submitted" && entry.date.soon);
    const actNow = open.filter(isActNow).sort(byDate);
    const rest = open.filter((entry) => !isActNow(entry));
    const next = rest
      .filter((entry) => entry.status === "in" || entry.status === "drafting")
      .sort((a, b) => byDate(a, b) || byAmount(a, b) || byTitle(a, b));
    const decide = rest
      .filter((entry) => entry.status === "watch")
      .sort((a, b) => byNewest(a.record, b.record));
    const waiting = rest
      .filter((entry) => entry.status === "submitted")
      .sort((a, b) => byDate(a, b) || byTitle(a, b));
    const limited = (
      entries: readonly Dated[],
      key: z.output<typeof showSchema>,
    ): readonly Dated[] =>
      show.success && show.data === key
        ? entries
        : entries.slice(0, SECTION_LIMIT);
    const rows = (entries: readonly Dated[]): Promise<AgendaRow[]> =>
      Promise.all(entries.map((entry) => row(entry, types, visibilityScope)));

    const withStatus = (status: OpportunityStatus): Record_[] =>
      records.filter((record) => record.metadata.status === status);
    const passedRecords = withStatus("passed").sort((a, b) =>
      b.updated.localeCompare(a.updated),
    );
    const pursued = open.filter(
      (entry) => entry.status === "in" || entry.status === "drafting",
    );
    const amounts = sumAmounts(
      open.map((entry) => entry.record.metadata.amount),
    );
    const themes = passThemes(
      all.filter((record) => record.metadata.status === "passed"),
    )
      .themes.slice(0, PICKABLE_THEMES)
      .map(({ theme }) => theme);
    const shownThemes = passThemes(passedRecords);
    const watch = all
      .filter(
        (record) =>
          record.metadata.status === "watch" &&
          (!lens.success || kindsOf(lens.data).includes(record.metadata.kind)),
      )
      .sort(byNewest);

    return {
      today: day,
      ...(lens.success ? { lens: lens.data } : {}),
      ...(show.success ? { show: show.data } : {}),
      lensCounts: LENSES.map(({ value, kinds }) => ({
        value,
        count: dated(all).filter((entry) =>
          kinds.includes(entry.record.metadata.kind),
        ).length,
      })),
      actNow: {
        rows: await rows(actNow),
        late: actNow.some((entry) => entry.date.overdue),
      },
      next: { total: next.length, rows: await rows(limited(next, "next")) },
      decide: {
        total: decide.length,
        // Only Decide shows the prepared call; the walk shows it in full.
        rows: await Promise.all(
          limited(decide, "decide").map(async (entry) => ({
            ...(await row(entry, types, visibilityScope)),
            ...rowSuggestion(entry.record),
          })),
        ),
        ...(watch[0] ? { walkStart: watch[0].id } : {}),
      },
      waiting: {
        total: waiting.length,
        undated: waiting.filter((entry) => entry.date.date === undefined)
          .length,
        rows: await rows(limited(waiting, "waiting")),
      },
      passed:
        show.success && show.data === "passed"
          ? passedRecords.map((record) => ({
              id: record.id,
              title: record.metadata.title,
              metadata: [
                record.metadata.kind,
                record.metadata.organization ?? "",
                record.metadata.amount ?? "",
              ].filter((segment) => segment.length > 0),
              reason: record.metadata.passedReason ?? "",
            }))
          : [],
      ...(asked.triage
        ? {
            triage: await walk(
              asked.triage,
              watch,
              all,
              day,
              types,
              visibilityScope,
            ),
          }
        : {}),
      overview: {
        counts: REACH.map(({ status }) => ({
          status,
          count: withStatus(status).length,
        })),
        lost: withStatus("lost").length,
        passed: passedRecords.length,
        pursuing: sumsOf(
          withStatus("in").map((record) => record.metadata.amount),
        ),
        out: sumsOf(
          withStatus("submitted").map((record) => record.metadata.amount),
        ),
        missing: amounts.missing,
        unclear: amounts.unclear,
        pursued: pursued.length,
        undatedPursued: pursued.filter((entry) => entry.date.date === undefined)
          .length,
        themes: [...shownThemes.themes],
        ungrouped: shownThemes.ungrouped,
      },
      themes,
    };
  };

  /** The record a change is for, as it stands; refused when gone or moved on. */
  const current = async (
    caller: OperatorCaller | null,
    input: { entityId: string; from?: OpportunityStatus | undefined },
  ): Promise<{
    entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>;
    status: OpportunityStatus;
  }> => {
    if (!caller) throw new Error("Changing an opportunity requires an admin");
    const entity = await service.getEntity({
      entityType: OPPORTUNITY,
      id: input.entityId,
      visibilityScope: permissionToVisibilityScope(caller.permission),
    });
    if (!entity) {
      throw new SdkError("not_found", {
        publicMessage: "This opportunity is no longer here.",
      });
    }
    const status = opportunityStatusSchema.safeParse(entity.metadata["status"]);
    if (!status.success) {
      throw new SdkError("conflict", {
        publicMessage: "This opportunity has no status the agenda knows.",
      });
    }
    if (input.from !== undefined && input.from !== status.data) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is now ${statusLabel(status.data)}; your move was not applied.`,
      });
    }
    return { entity, status: status.data };
  };

  /** Writes the record as the rules read it; what they refuse is said, not written. */
  const write = async (
    entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>,
    metadata: Record<string, unknown>,
    refused: (issues: readonly { field: string; message: string }[]) => string,
  ): Promise<Record<string, never>> => {
    // The record's own rules, which the entity service applies to every
    // write, decide; the agenda only says what they refused.
    const checked = opportunityMetadataSchema.safeParse(metadata);
    if (!checked.success) {
      throw new SdkError("invalid_input", {
        publicMessage: refused(
          checked.error.issues.map((issue) => ({
            field: String(issue.path[0] ?? ""),
            message: issue.message,
          })),
        ),
      });
    }
    const result = await service.updateEntity({
      entity: { ...entity, metadata: checked.data },
      options: { expectedContentHash: entity.contentHash },
    });
    if (result.skipReason === "content-conflict") {
      throw new SdkError("conflict", {
        publicMessage:
          "This opportunity changed while you moved it; try again.",
      });
    }
    return {};
  };

  /** Moves a record as the lifecycle declares; the shell has checked its status allows it. */
  const move = async (
    caller: OperatorCaller | null,
    actionName: string,
    input: {
      entityId: string;
      from?: OpportunityStatus | undefined;
      reason?: string | undefined;
      theme?: string | undefined;
      submittedAt?: string | undefined;
    },
  ): Promise<Record<string, never>> => {
    const { entity, status } = await current(caller, input);
    const to = OPPORTUNITY_LIFECYCLE.steps.find(
      (step) => step.action === actionName && step.from.includes(status),
    )?.to;
    if (to === undefined) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is ${statusLabel(status)}; that move is not open to it.`,
      });
    }
    // A theme picked is the reason too, unless one is written: then both stay.
    const theme = input.theme?.trim() ?? "";
    const reason = [input.reason, theme]
      .map((given) => given?.trim() ?? "")
      .find((given) => given.length > 0);
    const sent = input.submittedAt?.trim();
    return write(
      entity,
      {
        ...entity.metadata,
        status: to,
        ...(actionName === passAction.name && reason
          ? { passedReason: reason }
          : {}),
        ...(actionName === passAction.name && theme.length > 0
          ? { passedTheme: theme }
          : {}),
        ...(actionName === submitAction.name
          ? { submittedAt: sent && sent.length > 0 ? sent : today(now()) }
          : {}),
      },
      (issues) => refusal(actionName, issues),
    );
  };

  /** A change that keeps the status: allowed only from the statuses it names. */
  const edit = async (
    caller: OperatorCaller | null,
    input: { entityId: string; from?: OpportunityStatus | undefined },
    allowed: readonly OpportunityStatus[],
    change: (
      entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>,
    ) => Promise<Record<string, never>>,
  ): Promise<Record<string, never>> => {
    const { entity, status } = await current(caller, input);
    if (!allowed.includes(status)) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is ${statusLabel(status)}; that is not open to it.`,
      });
    }
    return change(entity);
  };

  const done = (
    caller: OperatorCaller | null,
    input: z.output<typeof doneAction.input>,
  ): Promise<Record<string, never>> =>
    edit(caller, input, ["in", "drafting"], (entity) => {
      const nextStep = input.nextStep?.trim() ?? "";
      if (nextStep.length === 0) {
        throw new SdkError("invalid_input", {
          publicMessage: "Not saved: say what comes next.",
        });
      }
      return write(entity, { ...entity.metadata, nextStep }, (issues) =>
        refusal(doneAction.name, issues),
      );
    });

  const decideBy = (
    caller: OperatorCaller | null,
    input: z.output<typeof decideByAction.input>,
  ): Promise<Record<string, never>> =>
    edit(caller, input, ["submitted"], (entity) =>
      write(
        entity,
        { ...entity.metadata, decisionBy: input.decisionBy?.trim() ?? "" },
        () => "Not saved: write the decision date as YYYY-MM-DD.",
      ),
    );

  /** The agenda as the agent reads it: its sections, without the triage walk. */
  const read = async (
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>> => {
    const data = await load(caller, input);
    return {
      today: data.today,
      actNow: data.actNow,
      next: data.next,
      decide: { total: data.decide.total, rows: data.decide.rows },
      waiting: { total: data.waiting.total, rows: data.waiting.rows },
      passed: data.passed,
      themes: data.themes,
    };
  };

  return { load, read, move, done, decideBy };
}

/** What the record rules refused, in a sentence for the person who moved it. */
function refusal(
  actionName: string,
  issues: readonly { field: string; message: string }[],
): string {
  if (issues.some(({ field }) => field === "passedReason")) {
    return "Not passed: say why. A passed opportunity keeps its reason, so a later search finds it.";
  }
  if (issues.some(({ field }) => field === "submittedAt")) {
    return "Not submitted: write the date it was sent as YYYY-MM-DD.";
  }
  const verb =
    actionName === passAction.name
      ? "passed"
      : actionName === doneAction.name
        ? "saved"
        : "moved";
  return `Not ${verb}: ${issues.map(({ field, message }) => (field ? `${field}: ${message}` : message)).join("; ")}.`;
}
