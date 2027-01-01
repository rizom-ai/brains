import {
  entityLifecycleSchema,
  type EntityLifecycle,
  type EntityLifecycleInput,
} from "@brains/sdk/services";
import {
  OPPORTUNITY_ENTITY_TYPE,
  opportunityKindSchema,
  opportunityStatusSchema,
  suggestedCallSchema,
  type OpportunityKind,
  type OpportunityStatus,
} from "@brains/opportunity-pipeline";
import { queryOffsetSchema } from "@brains/utils/query";
import { z } from "@brains/utils/zod";

export const OPPORTUNITY: typeof OPPORTUNITY_ENTITY_TYPE =
  OPPORTUNITY_ENTITY_TYPE;
export const MAIL_ITEM = "mail-item";

/** A section shows this many rows until asked for all. */
export const SECTION_LIMIT = 8;
/** A column of the board shows this many, the last changed first. */
export const COLUMN_LIMIT = 25;
/** The list names this many records that must be corrected. */
export const FAULTY_LIMIT = 20;
/** The list shows its records this many at a time. */
export const PAGE_LIMIT = 50;
/** The most records of one status the agenda reads. */
export const STATUS_LIMIT = 500;
/** Pass… offers this many themes, most used first. */
export const PICKABLE_THEMES = 12;
/** Catalog links accept entity ids up to this length. */
export const LINKABLE_ID_LENGTH = 120;

export const openStatusSchema: z.ZodEnum<{
  watch: "watch";
  in: "in";
  drafting: "drafting";
  submitted: "submitted";
}> = z.enum(["watch", "in", "drafting", "submitted"]);
export type OpenStatus = z.output<typeof openStatusSchema>;

/**
 * Where an opportunity stands, and the moves between. The agenda's moves
 * follow it, the shell refuses a move the record's status does not allow,
 * and Studio draws it on the record's own page. Submitted and Pass ask for
 * the value the record rules require: the date sent, and why.
 */
export const OPPORTUNITY_LIFECYCLE_INPUT: EntityLifecycleInput = {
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
};

export const OPPORTUNITY_LIFECYCLE: EntityLifecycle =
  entityLifecycleSchema.parse(OPPORTUNITY_LIFECYCLE_INPUT);

export function statusLabel(status: OpportunityStatus): string {
  return (
    OPPORTUNITY_LIFECYCLE.states.find((state) => state.id === status)?.label ??
    status
  );
}

/** A lens narrows the agenda to a group of kinds; employment and other are under All only. */
export const lensSchema: z.ZodEnum<{
  investments: "investments";
  grants: "grants";
  partners: "partners";
}> = z.enum(["investments", "grants", "partners"]);
export type Lens = z.output<typeof lensSchema>;

export const LENSES: readonly {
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

/** Which section shows all its rows. */
export const showSchema: z.ZodEnum<{
  next: "next";
  decide: "decide";
  waiting: "waiting";
}> = z.enum(["next", "decide", "waiting"]);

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
export type EntryLink = z.output<typeof linkSchema>;

const projectLink: z.ZodObject<{
  value: z.ZodString;
  title: z.ZodString;
  count: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  value: z.string(),
  title: z.string(),
  count: z.number().int().nonnegative().optional(),
});
const rowSchema: z.ZodObject<{
  canStart: z.ZodOptional<z.ZodBoolean>;
  projects: z.ZodOptional<z.ZodArray<typeof projectLink>>;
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
  canStart: z.boolean().optional(),
  projects: z.array(projectLink).optional(),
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
export type AgendaRow = z.output<typeof rowSchema>;

/** A record of any status, as the board and the list show it. */
const listedSchema: z.ZodObject<
  Omit<(typeof rowSchema)["shape"], "status"> & {
    status: typeof opportunityStatusSchema;
    reason: z.ZodOptional<z.ZodString>;
  }
> = rowSchema.extend({
  status: opportunityStatusSchema,
  /** Why it was passed. */
  reason: z.string().optional(),
});
export type ListedRow = z.output<typeof listedSchema>;

const sectionSchema: z.ZodObject<{
  total: z.ZodNumber;
  rows: z.ZodArray<typeof rowSchema>;
}> = z.object({
  total: z.number(),
  rows: z.array(rowSchema),
});

const factSchema: z.ZodObject<{
  label: z.ZodString;
  value: z.ZodString;
  tone: z.ZodOptional<typeof toneSchema>;
}> = z.object({
  label: z.string(),
  value: z.string(),
  tone: toneSchema.optional(),
});

const focusSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  status: typeof opportunityStatusSchema;
  text: z.ZodString;
  revision: z.ZodString;
  wordsRevision: z.ZodString;
  canStart: z.ZodOptional<z.ZodBoolean>;
  projects: z.ZodOptional<z.ZodArray<typeof projectLink>>;
  suggestion: z.ZodOptional<
    z.ZodObject<{
      call: typeof suggestedCallSchema;
      reason: z.ZodString;
      fit: z.ZodString;
    }>
  >;
  facts: z.ZodArray<typeof factSchema>;
  linked: z.ZodArray<typeof linkSchema>;
  elsewhere: z.ZodArray<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: z.string(),
  title: z.string(),
  status: opportunityStatusSchema,
  /** The record's own text. */
  text: z.string(),
  /** The version of the whole record, for a review to compare against. */
  revision: z.string(),
  /** The version of its title and text alone. */
  wordsRevision: z.string(),
  canStart: z.boolean().optional(),
  projects: z.array(projectLink).optional(),
  /** The brain's prepared call, its reason and why it may fit. */
  suggestion: z
    .object({ call: suggestedCallSchema, reason: z.string(), fit: z.string() })
    .optional(),
  facts: z.array(factSchema),
  linked: z.array(linkSchema),
  /** Entries on other brains, or of types this brain does not hold. */
  elsewhere: z.array(z.string()),
  url: z.string().optional(),
});
export type Focus = z.output<typeof focusSchema>;

/** The record asked for: as it stands, one the rules refuse, or gone. */
const openSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      state: z.ZodLiteral<"record">;
      record: typeof focusSchema;
    }>,
    z.ZodObject<{
      state: z.ZodLiteral<"unreadable">;
      id: z.ZodString;
      title: z.ZodString;
    }>,
    z.ZodObject<{ state: z.ZodLiteral<"gone"> }>,
  ]
> = z.discriminatedUnion("state", [
  z.object({ state: z.literal("record"), record: focusSchema }),
  z.object({
    state: z.literal("unreadable"),
    id: z.string(),
    title: z.string(),
  }),
  z.object({ state: z.literal("gone") }),
]);
export type Open = z.output<typeof openSchema>;

/** Where the triage walk stands: on a record, past the last, or with nothing to walk. */
const triageSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      state: z.ZodLiteral<"record">;
      record: typeof focusSchema;
      position: z.ZodNumber;
      total: z.ZodNumber;
      skipTo: z.ZodOptional<z.ZodString>;
    }>,
    z.ZodObject<{
      state: z.ZodLiteral<"end">;
      remaining: z.ZodNumber;
      first: z.ZodString;
    }>,
    z.ZodObject<{ state: z.ZodLiteral<"empty"> }>,
  ]
> = z.discriminatedUnion("state", [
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
export type Triage = z.output<typeof triageSchema>;

/** The board's columns: every status that is still on its way. */
export const BOARD_STATUSES: readonly OpenStatus[] = openStatusSchema.options;

/** What the list is narrowed to, and in which order. */
const listQuerySchema: z.ZodObject<{
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<typeof opportunityStatusSchema>;
  sort: z.ZodOptional<z.ZodLiteral<"due">>;
}> = z.object({
  q: z.string().optional(),
  status: opportunityStatusSchema.optional(),
  sort: z.literal("due").optional(),
});
export type ListQuery = z.output<typeof listQuerySchema>;

/** A record whose data break its rules, as a file changed by hand can. */
const faultySchema: z.ZodObject<{ id: z.ZodString; title: z.ZodString }> =
  z.object({ id: z.string(), title: z.string() });
export type Faulty = z.output<typeof faultySchema>;

/** The board by column, or a page of the list; neither with the agenda. */
const shownSchema: z.ZodObject<{
  rows: z.ZodArray<typeof listedSchema>;
  counts: z.ZodArray<z.ZodNumber>;
  faulty: z.ZodArray<typeof faultySchema>;
  list: z.ZodOptional<
    z.ZodObject<
      (typeof listQuerySchema)["shape"] & {
        offset: z.ZodNumber;
        total: z.ZodNumber;
      }
    >
  >;
}> = z.object({
  rows: z.array(listedSchema),
  /** How many each column holds, which may be more than it shows. */
  counts: z.array(z.number()),
  /** On the list's first page, those that must be corrected to be read. */
  faulty: z.array(faultySchema),
  list: listQuerySchema
    .extend({ offset: z.number(), total: z.number() })
    .optional(),
});

const projectFilter = z.string().min(1).max(160);
const projectChoice: z.ZodObject<{ value: z.ZodString; label: z.ZodString }> =
  z.object({ value: projectFilter, label: z.string() });
export const dataSchema: z.ZodObject<{
  project: z.ZodOptional<z.ZodString>;
  projectChoices: z.ZodOptional<z.ZodArray<typeof projectChoice>>;
  today: z.ZodString;
  lens: z.ZodOptional<typeof lensSchema>;
  show: z.ZodOptional<typeof showSchema>;
  lensCounts: z.ZodArray<
    z.ZodObject<{ value: typeof lensSchema; count: z.ZodNumber }>
  >;
  actNow: z.ZodObject<{
    rows: z.ZodArray<typeof rowSchema>;
    late: z.ZodBoolean;
  }>;
  next: typeof sectionSchema;
  decide: z.ZodObject<
    (typeof sectionSchema)["shape"] & { walkStart: z.ZodOptional<z.ZodString> }
  >;
  waiting: z.ZodObject<
    (typeof sectionSchema)["shape"] & { undated: z.ZodNumber }
  >;
  shown: z.ZodOptional<typeof shownSchema>;
  asked: z.ZodOptional<z.ZodString>;
  open: z.ZodOptional<typeof openSchema>;
  triage: z.ZodOptional<typeof triageSchema>;
  overview: z.ZodObject<{
    counts: z.ZodArray<
      z.ZodObject<{
        status: typeof opportunityStatusSchema;
        count: z.ZodNumber;
      }>
    >;
    lost: z.ZodNumber;
    passed: z.ZodNumber;
    pursuing: z.ZodString;
    out: z.ZodString;
    missing: z.ZodNumber;
    unclear: z.ZodNumber;
    pursued: z.ZodNumber;
    undatedPursued: z.ZodNumber;
    themes: z.ZodArray<z.ZodObject<{ theme: z.ZodString; count: z.ZodNumber }>>;
    ungrouped: z.ZodNumber;
  }>;
  themes: z.ZodArray<z.ZodString>;
}> = z.object({
  /** Today, the date sent a Submitted move offers. */
  project: projectFilter.optional(),
  projectChoices: z.array(projectChoice).optional(),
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
  shown: shownSchema.optional(),
  /** The id the page was asked to open, in the walk or by itself. */
  asked: z.string().optional(),
  open: openSchema.optional(),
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
export type AgendaData = z.output<typeof dataSchema>;

/**
 * How the page shows its records, the lens, the section shown in full, what
 * the list is narrowed to, the open record and the triage walk live in the
 * URL. `listAsked` reads those of the list.
 */
export const agendaQuerySchema: z.ZodObject<{
  project: z.ZodOptional<z.ZodString>;
  view: z.ZodOptional<z.ZodString>;
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<z.ZodString>;
  sort: z.ZodOptional<z.ZodString>;
  offset: typeof queryOffsetSchema;
  lens: z.ZodOptional<z.ZodString>;
  show: z.ZodOptional<z.ZodString>;
  opportunity: z.ZodOptional<z.ZodString>;
  triage: z.ZodOptional<z.ZodString>;
}> = z.object({
  project: projectFilter.optional(),
  view: z.string().optional(),
  q: z.string().optional(),
  status: z.string().optional(),
  sort: z.string().optional(),
  offset: queryOffsetSchema,
  lens: z.string().optional(),
  show: z.string().optional(),
  opportunity: z.string().optional(),
  triage: z.string().optional(),
});

const wordsSchema: z.ZodString = z.string().trim().min(1).max(200);

/**
 * What the list is asked to show; nothing where the page is the agenda or the
 * board. A filter it does not know is none.
 */
export function listAsked({
  view,
  q,
  status,
  sort,
}: Pick<z.output<typeof agendaQuerySchema>, "view" | "q" | "status" | "sort">):
  ListQuery | undefined {
  if (view !== "list") return undefined;
  const words = wordsSchema.safeParse(q).data;
  const stands = opportunityStatusSchema.safeParse(status).data;
  return {
    ...(words ? { q: words } : {}),
    ...(stands ? { status: stands } : {}),
    ...(sort === "due" ? { sort } : {}),
  };
}

const perspective: z.ZodEnum<{
  agenda: "agenda";
  list: "list";
  board: "board";
}> = z.enum(["agenda", "list", "board"]);
const pageView: z.ZodObject<
  { query: z.ZodRecord<z.ZodString, z.ZodString>; total: z.ZodNumber },
  z.core.$strict
> = z.strictObject({
  query: z.record(z.string(), z.string()),
  total: z.number().int().nonnegative(),
});
export const readInput: z.ZodObject<
  {
    view: z.ZodOptional<typeof perspective>;
    project: z.ZodOptional<z.ZodString>;
    sort: z.ZodOptional<z.ZodLiteral<"due">>;
    present: z.ZodOptional<z.ZodBoolean>;
    lens: z.ZodOptional<typeof lensSchema>;
    show: z.ZodOptional<typeof showSchema>;
    q: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<typeof opportunityStatusSchema>;
    opportunity: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  view: perspective
    .optional()
    .describe(
      "The view they name: board has a column for each open status; list has every record, closed ones too, and is the only one with q, status and sort; agenda groups the open ones by what to do next. Without a name, the page's own view.",
    ),
  project: projectFilter
    .optional()
    .describe(
      "Only the opportunities linked to this project. A name after 'only' is most likely one: give the name as they wrote it, not as q; an unknown one is refused with the names there are. Leave out for all projects. The rows do not name their project, so never infer it from a title.",
    ),
  sort: z.literal("due").optional().describe("Due first, list only."),
  present: z
    .boolean()
    .optional()
    .describe(
      "True when they ask to open, show, see, list, narrow, widen, sort or switch opportunities ('show our opportunities', 'only River Voices', 'as a board', 'due first', 'all of them again'): Studio then shows this selection on the Opportunities page, or offers a link to it. The other fields are the whole selection: repeat every filter that stays, leave out one they drop. Then answer with the facts in a sentence, not a list, and say nothing about the page or view itself. Absent for a question about them, such as how many, which, who or when.",
    ),
  lens: lensSchema
    .optional()
    .describe("Only investments, grants and calls, or partners and clients."),
  show: showSchema
    .optional()
    .describe("The section to list in full; the others show their first rows."),
  q: wordsSchema
    .optional()
    .describe(
      "Words to find records of any status by, passed and lost included; they come in found.",
    ),
  status: opportunityStatusSchema
    .optional()
    .describe("List every record of this status, in found."),
  opportunity: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Only before reword: a listed record's id (not its title), for its wordsRevision. Otherwise read a record with system_get.",
    ),
});
export const readOutput: z.ZodObject<{
  pageView: z.ZodOptional<typeof pageView>;
  projectChoices: z.ZodOptional<z.ZodArray<typeof projectChoice>>;
  today: z.ZodString;
  actNow: z.ZodObject<{
    rows: z.ZodArray<typeof rowSchema>;
    late: z.ZodBoolean;
  }>;
  next: typeof sectionSchema;
  decide: typeof sectionSchema;
  waiting: typeof sectionSchema;
  found: z.ZodOptional<
    z.ZodObject<{ total: z.ZodNumber; rows: z.ZodArray<typeof listedSchema> }>
  >;
  open: z.ZodOptional<typeof focusSchema>;
  themes: z.ZodArray<z.ZodString>;
}> = z.object({
  pageView: pageView.optional(),
  projectChoices: z.array(projectChoice).optional(),
  today: z.string(),
  actNow: z.object({ rows: z.array(rowSchema), late: z.boolean() }),
  next: sectionSchema,
  decide: sectionSchema,
  waiting: sectionSchema,
  /** What the words and the status asked for leave, last changed first. */
  found: z
    .object({ total: z.number(), rows: z.array(listedSchema) })
    .optional(),
  /** The record asked for by id. */
  open: focusSchema.optional(),
  /** The themes passed for before, most used first. */
  themes: z.array(z.string()),
});
