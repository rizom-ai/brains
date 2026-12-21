import type {
  BaseEntity,
  EntityContentForm,
} from "@brains/sdk/internal/entity-runtime";
import {
  firstPartyJobHandler,
  type FirstPartyJobHandler,
} from "@brains/sdk/internal/service-runtime";
import {
  opportunityMetadataSchema,
  suggestedCallSchema,
  suggestionOf,
  type OpportunityMetadata,
  type OpportunityStatus,
  type OpportunitySuggestion,
} from "@brains/opportunity-pipeline";
import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { matchTheme, passThemes } from "./pass-themes";
import { opportunityBody, suggestionBasis } from "./suggestion-basis";

/** The job that prepares a watch record's suggested call. */
export const PREPARE_SUGGESTION_JOB = "prepare-suggestion";
/** The job that groups a passed record's reason under a theme. */
export const ASSIGN_PASS_THEME_JOB = "assign-pass-theme";

/** The most of a record's body the model reads. */
const BODY_CHARS = 4_000;
/** The most pursued records the model is shown. */
const PURSUED_LIMIT = 30;
/** The most themes the model is shown. */
const THEME_LIMIT = 15;
/** The recent pass reasons the model is shown. */
const RECENT_REASONS = 5;
/** The most of one line the model is shown. */
const LINE_CHARS = 160;
/** The most of the brain's description the model is shown. */
const ABOUT_CHARS = 1_200;

/** What the suggestion jobs read, write and ask through. */
export interface SuggestionJobDeps {
  /** An opportunity as stored; none when it is gone. */
  readonly readStored: (id: string) => Promise<BaseEntity | null>;
  /** The opportunities in one status, as stored. */
  readonly listByStatus: (status: OpportunityStatus) => Promise<BaseEntity[]>;
  /** What a read of an opportunity hands back in content: a body or a document. */
  readonly readForm: () => EntityContentForm;
  /**
   * Write the record through the entity service as a service, refused as
   * "changed" when it is no longer the one read.
   */
  readonly update: (
    entity: BaseEntity,
    expectedContentHash: string,
  ) => Promise<"written" | "changed">;
  /** The brain's text model, its answer checked by the schema. */
  readonly generateObject: <T>(
    prompt: string,
    schema: z.ZodType<T>,
  ) => Promise<{ object: T }>;
  /** Who the brain is and what it does, in its own words. */
  readonly about: () => string;
  readonly now: () => Date;
  readonly logger: Pick<Logger, "warn" | "debug">;
}

export interface PrepareSuggestionResult {
  readonly status:
    "prepared" | "current" | "not-watch" | "gone" | "discarded" | "failed";
}

export type AssignPassThemeResult =
  | { readonly status: "themed"; readonly theme: string }
  | {
      readonly status: "kept" | "not-passed" | "gone" | "discarded" | "failed";
    };

const modelSuggestionSchema = z.object({
  call: suggestedCallSchema,
  reason: z.string().trim().min(1).max(300),
  fit: z.string().trim().min(1).max(800),
});

const modelThemeSchema = z.object({
  theme: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .refine((theme) => theme.split(/\s+/).length <= 6, {
      message: "A theme is two to five words",
    }),
});

const jobInputSchema: z.ZodObject<{ opportunityId: z.ZodString }> = z.object({
  opportunityId: z.string().min(1),
});
export type SuggestionJobInput = z.output<typeof jobInputSchema>;

interface Read {
  readonly stored: BaseEntity;
  readonly metadata: OpportunityMetadata;
  /** The form the record was read in. */
  readonly form: EntityContentForm;
}

async function read(
  deps: SuggestionJobDeps,
  id: string,
): Promise<Read | undefined> {
  const stored = await deps.readStored(id);
  if (!stored) return undefined;
  const metadata = opportunityMetadataSchema.safeParse(stored.metadata);
  return metadata.success
    ? { stored, metadata: metadata.data, form: deps.readForm() }
    : undefined;
}

const line = (text: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > LINE_CHARS ? `${flat.slice(0, LINE_CHARS)}…` : flat;
};

const metadataOf = (stored: BaseEntity): OpportunityMetadata[] => {
  const parsed = opportunityMetadataSchema.safeParse(stored.metadata);
  return parsed.success ? [parsed.data] : [];
};

const bulleted = (lines: readonly string[], none: string): string =>
  lines.length > 0 ? lines.map((each) => `- ${each}`).join("\n") : none;

/** The themes passed records hold, with counts, and the latest reasons given. */
async function passHistory(
  deps: SuggestionJobDeps,
  exceptId?: string,
): Promise<{ themes: string[]; counted: string; recent: string }> {
  const passed = (await deps.listByStatus("passed"))
    .filter((stored) => stored.id !== exceptId)
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const records = passed.flatMap(metadataOf);
  const { themes } = passThemes(records.map((metadata) => ({ metadata })));
  const shown = themes.slice(0, THEME_LIMIT);
  const recent = records
    .map((metadata) => line(metadata.passedReason ?? ""))
    .filter(
      (reason, index, all) =>
        reason.length > 0 && all.indexOf(reason) === index,
    )
    .slice(0, RECENT_REASONS);
  return {
    themes: shown.map(({ theme }) => theme),
    counted: bulleted(
      shown.map(({ theme, count }) => `${theme} (${count})`),
      "(none yet)",
    ),
    recent: bulleted(recent, "(none yet)"),
  };
}

/** The records being pursued, by title and kind. */
async function pursuedTitles(deps: SuggestionJobDeps): Promise<string> {
  const pursued = (
    await Promise.all(
      (["in", "drafting", "submitted"] as const).map((status) =>
        deps.listByStatus(status),
      ),
    )
  )
    .flat()
    .flatMap(metadataOf)
    .slice(0, PURSUED_LIMIT)
    .map((metadata) => `${line(metadata.title)} (${metadata.kind})`);
  return bulleted(pursued, "(nothing pursued yet)");
}

function suggestionPrompt(input: {
  about: string;
  today: string;
  record: Read;
  pursued: string;
  themes: string;
  recent: string;
}): string {
  const { metadata, stored, form } = input.record;
  const body = opportunityBody(stored.content, form).slice(0, BODY_CHARS);
  const fields: [string, string | undefined][] = [
    ["Title", metadata.title],
    ["Kind", metadata.kind],
    ["Organization", metadata.organization],
    ["Amount", metadata.amount],
    ["Deadline", metadata.deadline],
    ["URL", metadata.url],
    ["Applicant", metadata.applicant],
    ["Next step", metadata.nextStep],
  ];
  return [
    'You prepare a decision for the person who decides which opportunities to pursue. Suggest a call on the opportunity below: "go" to pursue it, or "pass". You only suggest; they decide.',
    `Who we are:\n${input.about.slice(0, ABOUT_CHARS)}`,
    `What we are pursuing now:\n${input.pursued}`,
    `Why we passed on opportunities before, by theme with counts:\n${input.themes}`,
    `Recent reasons we passed:\n${input.recent}`,
    `Today is ${input.today}.`,
    `The opportunity:\n${fields
      .flatMap(([label, value]) => (value ? [`${label}: ${line(value)}`] : []))
      .join("\n")}\nNotes:\n${body.length > 0 ? body : "(none)"}`,
    "Answer with:\n- call: go or pass\n- reason: one line, at most 20 words, saying why that call\n- fit: one or two sentences on why it may fit us, or why not\nWrite in the language of the notes.",
  ].join("\n\n");
}

/**
 * Prepare a watch record's suggested call from the record, who the brain
 * is, what it pursues and why it passed before, and write it on the record:
 * only the suggestion. A record decided or changed meanwhile keeps what it
 * has; a failed answer leaves it as it was and is not tried again.
 */
export async function prepareSuggestion(
  deps: SuggestionJobDeps,
  opportunityId: string,
): Promise<PrepareSuggestionResult> {
  const record = await read(deps, opportunityId);
  if (!record) return { status: "gone" };
  if (record.metadata.status !== "watch") return { status: "not-watch" };
  const basis = suggestionBasis(
    { content: record.stored.content, metadata: record.metadata },
    record.form,
  );
  if (suggestionOf(record.metadata)?.suggestionBasis === basis)
    return { status: "current" };

  const [pursued, history] = await Promise.all([
    pursuedTitles(deps),
    passHistory(deps),
  ]);
  const prompt = suggestionPrompt({
    about: deps.about(),
    today: deps.now().toISOString().slice(0, 10),
    record,
    pursued,
    themes: history.counted,
    recent: history.recent,
  });
  const answer = await deps
    .generateObject(prompt, modelSuggestionSchema)
    .then(({ object }) => modelSuggestionSchema.parse(object))
    .catch((error: unknown) => {
      deps.logger.warn("Opportunity suggestion failed; the record keeps none", {
        opportunityId,
        error: getErrorMessage(error),
      });
      return undefined;
    });
  if (!answer) return { status: "failed" };

  // Read again: what was asked about must still be what the record says.
  const current = await read(deps, opportunityId);
  if (
    current?.metadata.status !== "watch" ||
    suggestionBasis(
      { content: current.stored.content, metadata: current.metadata },
      current.form,
    ) !== basis
  ) {
    return { status: "discarded" };
  }
  const suggestion: OpportunitySuggestion = {
    suggestedCall: answer.call,
    suggestedReason: line(answer.reason),
    suggestedFit: answer.fit.replace(/\s+/g, " "),
    suggestionBasis: basis,
    suggestionPreparedAt: deps.now().toISOString(),
  };
  const written = await deps.update(
    {
      ...current.stored,
      metadata: { ...current.stored.metadata, ...suggestion },
    },
    current.stored.contentHash,
  );
  return { status: written === "written" ? "prepared" : "discarded" };
}

function themePrompt(reason: string, themes: string): string {
  return [
    "We passed on an opportunity. Group the reason under a theme, so the reasons we pass for can be counted.",
    `The reason:\n${line(reason)}`,
    `The themes so far, with how many records each holds:\n${themes}`,
    'Reuse a theme from the list, word for word, when it fits the reason. Only when none fits, name a new one: two to five words, sentence case, general enough to hold other reasons like it, such as "Eligibility or geography" or "Timing: closed or missed".',
  ].join("\n\n");
}

/**
 * Group a passed record's reason under a theme, reusing one the brain has
 * when it fits, and write it on the record: only the theme. A theme someone
 * picked, before or while the model was asked, stays.
 */
export async function assignPassTheme(
  deps: SuggestionJobDeps,
  opportunityId: string,
): Promise<AssignPassThemeResult> {
  const record = await read(deps, opportunityId);
  if (!record) return { status: "gone" };
  if (record.metadata.status !== "passed") return { status: "not-passed" };
  if (record.metadata.passedTheme !== undefined) return { status: "kept" };
  const reason = record.metadata.passedReason ?? "";
  const history = await passHistory(deps, opportunityId);
  const answer = await deps
    .generateObject(themePrompt(reason, history.counted), modelThemeSchema)
    .then(({ object }) => modelThemeSchema.parse(object))
    .catch((error: unknown) => {
      deps.logger.warn("Pass theme failed; the record keeps none", {
        opportunityId,
        error: getErrorMessage(error),
      });
      return undefined;
    });
  if (!answer) return { status: "failed" };
  const theme = matchTheme(answer.theme, history.themes);

  const current = await read(deps, opportunityId);
  if (current?.metadata.status !== "passed") return { status: "discarded" };
  if (current.metadata.passedTheme !== undefined) return { status: "kept" };
  if (current.metadata.passedReason !== reason) return { status: "discarded" };
  const written = await deps.update(
    {
      ...current.stored,
      metadata: { ...current.stored.metadata, passedTheme: theme },
    },
    current.stored.contentHash,
  );
  return written === "written"
    ? { status: "themed", theme }
    : { status: "discarded" };
}

/**
 * The two jobs, run one at a time across every worker so a start-up's
 * backfill asks the model one record after another.
 */
export function suggestionJobs(
  deps: SuggestionJobDeps,
): readonly FirstPartyJobHandler[] {
  return [
    firstPartyJobHandler<SuggestionJobInput>({
      type: PREPARE_SUGGESTION_JOB,
      input: jobInputSchema,
      exclusive: true,
      process: ({ input }) => prepareSuggestion(deps, input.opportunityId),
    }),
    firstPartyJobHandler<SuggestionJobInput>({
      type: ASSIGN_PASS_THEME_JOB,
      input: jobInputSchema,
      exclusive: true,
      process: ({ input }) => assignPassTheme(deps, input.opportunityId),
    }),
  ];
}
