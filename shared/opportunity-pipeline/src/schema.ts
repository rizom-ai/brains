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

type OpportunityMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  kind: typeof opportunityKindSchema;
  status: typeof opportunityStatusSchema;
  applicant: z.ZodString;
  organization: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  amount: z.ZodOptional<z.ZodString>;
  deadline: z.ZodOptional<CalendarDateSchema>;
  decisionBy: z.ZodOptional<CalendarDateSchema>;
  submittedAt: z.ZodOptional<CalendarDateSchema>;
  passedReason: z.ZodOptional<z.ZodString>;
  nextStep: z.ZodOptional<z.ZodString>;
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
    url: z.string().url().optional(),
    /** As written: "€50k", "6–12 months living expenses". */
    amount: z.string().optional(),
    deadline: calendarDate.optional().meta({ studioColumn: "date" }),
    decisionBy: calendarDate.optional(),
    submittedAt: calendarDate.optional(),
    passedReason: z.string().optional(),
    nextStep: z.string().optional(),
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
