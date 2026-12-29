import { z } from "@brains/utils/zod";
import { parseEntryAddress } from "@brains/utils/entry-address";

/** The type an opportunity is stored as. */
export const OPPORTUNITY_ENTITY_TYPE = "opportunity";

/** What an opportunity is. */
export const opportunityKindSchema: z.ZodEnum<{
  grant: "grant";
  fellowship: "fellowship";
  programme: "programme";
  call: "call";
  competition: "competition";
  client: "client";
  partnership: "partnership";
  investment: "investment";
  employment: "employment";
  other: "other";
}> = z.enum([
  "grant",
  "fellowship",
  "programme",
  "call",
  "competition",
  "client",
  "partnership",
  "investment",
  "employment",
  "other",
]);

export type OpportunityKind = z.output<typeof opportunityKindSchema>;

/**
 * Where an opportunity stands in its application lifecycle.
 * - watch: seen, not decided
 * - in: decided to pursue
 * - drafting: application or proposal in progress
 * - submitted: waiting for an answer
 * - won / lost: the answer
 * - passed: decided against, or missed; the reason is kept
 */
export const opportunityStatusSchema: z.ZodEnum<{
  watch: "watch";
  in: "in";
  drafting: "drafting";
  submitted: "submitted";
  won: "won";
  lost: "lost";
  passed: "passed";
}> = z.enum(["watch", "in", "drafting", "submitted", "won", "lost", "passed"]);

export type OpportunityStatus = z.output<typeof opportunityStatusSchema>;

/** The statuses still before an answer, where a deadline matters. */
/** Those the team works on, each with a next step to do. */
export const PURSUED_STATUSES: readonly OpportunityStatus[] = [
  "in",
  "drafting",
];

export const OPEN_STATUSES: readonly OpportunityStatus[] = [
  "watch",
  "in",
  "drafting",
];

type CalendarDateSchema = z.ZodPipe<
  z.ZodUnion<readonly [z.ZodISODate, z.ZodISODateTime]>,
  z.ZodTransform<string, string>
>;

/**
 * A calendar date, `YYYY-MM-DD`. A date YAML reads unquoted reaches the
 * record as a timestamp at midnight; it is kept as the date it names.
 */
const calendarDate: CalendarDateSchema = z
  .union([z.iso.date(), z.iso.datetime()])
  .transform((value) => value.slice(0, 10));

type EntryAddressFieldSchema = z.ZodString;

/** Another entry, here (`note/x`) or on another brain (`@brain/note/x`). */
const entryAddress: EntryAddressFieldSchema = z
  .string()
  .refine((value) => parseEntryAddress(value) !== undefined, {
    message: "Expected an entry address such as note/x or @brain/note/x",
  });

/** The call a prepared suggestion makes on a `watch` record. */
export const suggestedCallSchema: z.ZodEnum<{ go: "go"; pass: "pass" }> =
  z.enum(["go", "pass"]);

export type SuggestedCall = z.output<typeof suggestedCallSchema>;

type OpportunitySuggestionSchema = z.ZodObject<{
  suggestedCall: typeof suggestedCallSchema;
  suggestedReason: z.ZodString;
  suggestedFit: z.ZodString;
  suggestionBasis: z.ZodString;
  suggestionPreparedAt: z.ZodISODateTime;
}>;

/**
 * A call the brain prepared on a `watch` record, for the person who decides:
 * go or pass, with a one-line reason and a sentence or two on why it may fit.
 * `suggestionBasis` is a hash of what it was prepared from, so a record that
 * has not changed is not prepared again. It never moves the record. Kept as
 * plain header fields, since a markdown header holds no nested object.
 */
export const opportunitySuggestionSchema: OpportunitySuggestionSchema =
  z.object({
    suggestedCall: suggestedCallSchema,
    suggestedReason: z.string().min(1),
    suggestedFit: z.string().min(1),
    suggestionBasis: z.string().min(1),
    suggestionPreparedAt: z.iso.datetime(),
  });

export type OpportunitySuggestion = z.output<
  typeof opportunitySuggestionSchema
>;

/** The suggestion a record holds, when it holds a whole one. */
export function suggestionOf(
  metadata: Readonly<Record<string, unknown>>,
): OpportunitySuggestion | undefined {
  const parsed = opportunitySuggestionSchema.safeParse(metadata);
  return parsed.success ? parsed.data : undefined;
}

/** Bookkeeping Studio's editor leaves out: the agenda shows it. */
const hiddenInStudio = { studioWidget: "hidden" } as const;

type OpportunityMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  kind: typeof opportunityKindSchema;
  status: typeof opportunityStatusSchema;
  applicant: z.ZodString;
  organization: z.ZodOptional<z.ZodString>;
  place: z.ZodOptional<z.ZodString>;
  latitude: z.ZodOptional<z.ZodNumber>;
  longitude: z.ZodOptional<z.ZodNumber>;
  url: z.ZodOptional<z.ZodString>;
  amount: z.ZodOptional<z.ZodString>;
  deadline: z.ZodOptional<CalendarDateSchema>;
  decisionBy: z.ZodOptional<CalendarDateSchema>;
  submittedAt: z.ZodOptional<CalendarDateSchema>;
  passedReason: z.ZodOptional<z.ZodString>;
  passedTheme: z.ZodOptional<z.ZodString>;
  nextStep: z.ZodOptional<z.ZodString>;
  suggestedCall: z.ZodOptional<typeof suggestedCallSchema>;
  suggestedReason: z.ZodOptional<z.ZodString>;
  suggestedFit: z.ZodOptional<z.ZodString>;
  suggestionBasis: z.ZodOptional<z.ZodString>;
  suggestionPreparedAt: z.ZodOptional<z.ZodISODateTime>;
  applications: z.ZodDefault<z.ZodArray<EntryAddressFieldSchema>>;
  sources: z.ZodDefault<z.ZodArray<EntryAddressFieldSchema>>;
}>;

/**
 * An opportunity's frontmatter, which is its metadata: what it is, who it
 * is for, where it stands, its dates and money as written, and the entries
 * that hold its applications and where it was found. The body holds why it
 * fits and what happened.
 */
export const opportunityMetadataSchema: OpportunityMetadataSchema = z
  .object({
    title: z.string().min(1),
    kind: opportunityKindSchema,
    status: opportunityStatusSchema,
    /** Who applies or receives, such as personal, bv or foundation. */
    applicant: z.string().min(1),
    organization: z.string().optional(),
    place: z.string().trim().min(1).max(240).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    url: z.string().url().optional(),
    /** As written: "€50k", "6–12 months living expenses". */
    amount: z.string().optional(),
    deadline: calendarDate.optional().meta({ studioColumn: "date" }),
    decisionBy: calendarDate.optional(),
    submittedAt: calendarDate.optional(),
    passedReason: z.string().optional(),
    /**
     * What kind of reason it was, such as "Eligibility or geography": picked
     * on Pass…, or assigned in the background from the reason. Groups the
     * reasons in the agenda's overview and its Pass… picks.
     */
    passedTheme: z.string().min(1).optional(),
    nextStep: z.string().optional(),
    // The brain's prepared call while the record is watched; never a status.
    suggestedCall: opportunitySuggestionSchema.shape.suggestedCall
      .optional()
      .meta(hiddenInStudio),
    suggestedReason: opportunitySuggestionSchema.shape.suggestedReason
      .optional()
      .meta(hiddenInStudio),
    suggestedFit: opportunitySuggestionSchema.shape.suggestedFit
      .optional()
      .meta(hiddenInStudio),
    suggestionBasis: opportunitySuggestionSchema.shape.suggestionBasis
      .optional()
      .meta(hiddenInStudio),
    suggestionPreparedAt: opportunitySuggestionSchema.shape.suggestionPreparedAt
      .optional()
      .meta(hiddenInStudio),
    applications: z.array(entryAddress).default([]),
    sources: z.array(entryAddress).default([]),
  })
  .superRefine((metadata, context) => {
    // Checked wherever the runtime validates the record: create, update and
    // import alike, since a persist check sees only the body.
    for (const [path, message] of opportunityRuleViolations(metadata)) {
      context.addIssue({ code: "custom", path: [path], message });
    }
  });

export type OpportunityMetadata = z.output<typeof opportunityMetadataSchema>;
export type OpportunityMetadataInput = z.input<
  typeof opportunityMetadataSchema
>;

/**
 * What a record must also hold for the status it is in: a passed record
 * says why, a submitted one says when. Empty when it holds them.
 */
export function opportunityRuleViolations(metadata: {
  readonly status: OpportunityStatus;
  readonly passedReason?: string | undefined;
  readonly submittedAt?: string | undefined;
}): Array<[field: string, message: string]> {
  const violations: Array<[field: string, message: string]> = [];
  if (metadata.status === "passed" && !metadata.passedReason) {
    violations.push([
      "passedReason",
      "A passed opportunity needs a passedReason",
    ]);
  }
  if (metadata.status === "submitted" && !metadata.submittedAt) {
    violations.push([
      "submittedAt",
      "A submitted opportunity needs a submittedAt date",
    ]);
  }
  return violations;
}
