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
import { z } from "@brains/utils/zod";

export const OPPORTUNITY: typeof OPPORTUNITY_ENTITY_TYPE =
  OPPORTUNITY_ENTITY_TYPE;
export const MAIL_ITEM = "mail-item";

/** A section shows this many rows until asked for all. */
export const SECTION_LIMIT = 8;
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

/** Which section shows all its rows, or the passed records. */
export const showSchema: z.ZodEnum<{
  next: "next";
  decide: "decide";
  waiting: "waiting";
  passed: "passed";
}> = z.enum(["next", "decide", "waiting", "passed"]);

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

export const dataSchema: z.ZodObject<{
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
  passed: z.ZodArray<typeof passedSchema>;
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

/** The lens, the section shown in full, the open record and the triage walk live in the URL. */
export const agendaQuerySchema: z.ZodObject<{
  lens: z.ZodOptional<z.ZodString>;
  show: z.ZodOptional<z.ZodString>;
  opportunity: z.ZodOptional<z.ZodString>;
  triage: z.ZodOptional<z.ZodString>;
}> = z.object({
  lens: z.string().optional(),
  show: z.string().optional(),
  opportunity: z.string().optional(),
  triage: z.string().optional(),
});

export const readInput: z.ZodObject<{
  lens: z.ZodOptional<typeof lensSchema>;
  show: z.ZodOptional<
    z.ZodEnum<{ next: "next"; decide: "decide"; waiting: "waiting" }>
  >;
  opportunity: z.ZodOptional<z.ZodString>;
}> = z.object({
  lens: lensSchema
    .optional()
    .describe("Only investments, grants and calls, or partners and clients."),
  show: z
    .enum(["next", "decide", "waiting"])
    .optional()
    .describe("The section to list in full; the others show their first rows."),
  opportunity: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Only before reword: a listed record's id (not its title), for its wordsRevision. Otherwise read a record with system_get.",
    ),
});
export const readOutput: z.ZodObject<{
  today: z.ZodString;
  actNow: z.ZodObject<{
    rows: z.ZodArray<typeof rowSchema>;
    late: z.ZodBoolean;
  }>;
  next: typeof sectionSchema;
  decide: typeof sectionSchema;
  waiting: typeof sectionSchema;
  passed: z.ZodArray<typeof passedSchema>;
  open: z.ZodOptional<typeof focusSchema>;
  themes: z.ZodArray<z.ZodString>;
}> = z.object({
  today: z.string(),
  actNow: z.object({ rows: z.array(rowSchema), late: z.boolean() }),
  next: sectionSchema,
  decide: sectionSchema,
  waiting: sectionSchema,
  passed: z.array(passedSchema),
  /** The record asked for by id. */
  open: focusSchema.optional(),
  /** The themes passed for before, most used first. */
  themes: z.array(z.string()),
});
