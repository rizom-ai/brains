import { z } from "@brains/utils/zod";
import { languageTagSchema } from "@brains/site-composition";
import {
  copySchema,
  fieldIdSchema,
  labelSchema,
  shownCopySchema,
  shownLabelSchema,
  slugSchema,
} from "./parts";
export { RESERVED_FIELD_IDS } from "./parts";
import {
  readingWordsIssues,
  scoringIssues,
  scoringSchema,
  type FormScoringSchema,
} from "./scoring";

/** A path on the brain's own site: lowercase segments, no trailing slash. */
const pathSchema: z.ZodString = z
  .string()
  .regex(/^(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/);

type TextFieldSchema<K extends string> = z.ZodObject<
  {
    kind: z.ZodLiteral<K>;
    id: z.ZodString;
    label: z.ZodString;
    required: z.ZodDefault<z.ZodBoolean>;
    maxLength: z.ZodDefault<z.ZodNumber>;
    autocomplete: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;
/** A field answered in text, bounded by what one post may carry. */
function textField<K extends string>(
  kind: K,
  limit: number,
  fallback: number,
): TextFieldSchema<K> {
  return z.strictObject({
    kind: z.literal(kind),
    id: fieldIdSchema,
    label: shownLabelSchema,
    required: z.boolean().default(false),
    maxLength: z.number().int().min(1).max(limit).default(fallback),
    /** The browser's autofill hint, such as `name`. */
    autocomplete: z
      .string()
      .regex(/^[a-z][a-z -]{0,39}$/)
      .optional(),
  });
}

type FormScoreSchema = z.ZodObject<
  {
    dimension: z.ZodString;
    outcome: z.ZodString;
    weight: z.ZodDefault<z.ZodNumber>;
  },
  z.core.$strict
>;
/** What choosing an option counts towards: an outcome in one dimension. */
const scoreSchema: FormScoreSchema = z.strictObject({
  dimension: slugSchema,
  outcome: slugSchema,
  weight: z.number().gt(0).max(100).default(1),
});
type FormOptionSchema = z.ZodObject<
  {
    value: z.ZodString;
    label: z.ZodString;
    scores: z.ZodOptional<z.ZodArray<FormScoreSchema>>;
  },
  z.core.$strict
>;
/** One answer a choice offers: what it posts, what the visitor reads, and,
 * in a scored form, what choosing it counts towards. */
const optionSchema: FormOptionSchema = z.strictObject({
  value: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
  label: shownLabelSchema,
  scores: z.array(scoreSchema).min(1).max(20).optional(),
});
type ChoiceFieldSchema = z.ZodObject<
  {
    kind: z.ZodLiteral<"choice">;
    id: z.ZodString;
    label: z.ZodString;
    required: z.ZodDefault<z.ZodBoolean>;
    options: z.ZodArray<FormOptionSchema>;
  },
  z.core.$strict
>;
type ChoicesFieldSchema = z.ZodObject<
  {
    kind: z.ZodLiteral<"choices">;
    id: z.ZodString;
    label: z.ZodString;
    required: z.ZodDefault<z.ZodBoolean>;
    options: z.ZodArray<FormOptionSchema>;
    max: z.ZodOptional<z.ZodNumber>;
  },
  z.core.$strict
>;
const optionsSchema = z
  .array(optionSchema)
  .min(1)
  .max(50)
  .meta({ translationKey: "value" });
/** One of a list, asked as radio buttons. */
const choiceFieldSchema: ChoiceFieldSchema = z.strictObject({
  kind: z.literal("choice"),
  id: fieldIdSchema,
  label: shownLabelSchema,
  required: z.boolean().default(false),
  options: optionsSchema,
});
/** Any of a list, asked as checkboxes; at most `max` of them. */
const choicesFieldSchema: ChoicesFieldSchema = z.strictObject({
  kind: z.literal("choices"),
  id: fieldIdSchema,
  label: shownLabelSchema,
  required: z.boolean().default(false),
  options: optionsSchema,
  max: z.number().int().min(1).max(50).optional(),
});

type FormFieldSchema = z.ZodDiscriminatedUnion<
  [
    TextFieldSchema<"text">,
    TextFieldSchema<"email">,
    TextFieldSchema<"longText">,
    ChoiceFieldSchema,
    ChoicesFieldSchema,
  ]
>;
export const formFieldSchema: FormFieldSchema = z.discriminatedUnion("kind", [
  textField("text", 1000, 200),
  textField("email", 254, 254),
  // Up to a document's length, such as a pasted paperstage; 4000 unless asked.
  textField("longText", 60000, 4000),
  choiceFieldSchema,
  choicesFieldSchema,
]);
export type FormField = z.output<typeof formFieldSchema>;
/** A field answered in text: its answer is one string of bounded length. */
export type FormTextField = Extract<FormField, { maxLength: number }>;
/** A field answered from a list of options. */
export type FormChoiceField = Extract<FormField, { options: unknown }>;

type Optional = z.ZodOptional<z.ZodString>;
type FormTranslationSchema = z.ZodObject<
  {
    title: Optional;
    pageTitle: Optional;
    intro: Optional;
    submitLabel: Optional;
    thanks: z.ZodOptional<
      z.ZodObject<{ title: Optional; body: Optional }, z.core.$strict>
    >;
    steps: z.ZodOptional<
      z.ZodArray<
        z.ZodObject<{ title: Optional; intro: Optional }, z.core.$strict>
      >
    >;
    fields: z.ZodOptional<
      z.ZodRecord<
        z.ZodString,
        z.ZodObject<
          {
            label: Optional;
            options: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
          },
          z.core.$strict
        >
      >
    >;
    dimensions: z.ZodOptional<
      z.ZodRecord<
        z.ZodString,
        z.ZodObject<
          {
            title: Optional;
            outcomes: z.ZodOptional<
              z.ZodRecord<
                z.ZodString,
                z.ZodObject<{ title: Optional; body: Optional }, z.core.$strict>
              >
            >;
          },
          z.core.$strict
        >
      >
    >;
    readings: z.ZodOptional<
      z.ZodRecord<
        z.ZodString,
        z.ZodObject<
          {
            title: Optional;
            unclear: Optional;
            bands: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
            axes: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
            lines: z.ZodOptional<
              z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodString>>
            >;
          },
          z.core.$strict
        >
      >
    >;
  },
  z.core.$strict
>;
/** A form's words in another language, by the ids of what they translate;
 * whatever it leaves out stays as written. */
const translationSchema: FormTranslationSchema = z.strictObject({
  title: labelSchema.optional(),
  pageTitle: labelSchema.optional(),
  intro: copySchema.optional(),
  submitLabel: labelSchema.optional(),
  thanks: z
    .strictObject({
      title: labelSchema.optional(),
      body: copySchema.optional(),
    })
    .optional(),
  /** By position, one for each step translated. */
  steps: z
    .array(
      z.strictObject({
        title: labelSchema.optional(),
        intro: copySchema.optional(),
      }),
    )
    .max(20)
    .optional(),
  fields: z
    .record(
      z.string(),
      z.strictObject({
        label: labelSchema.optional(),
        options: z.record(z.string(), labelSchema).optional(),
      }),
    )
    .optional(),
  dimensions: z
    .record(
      z.string(),
      z.strictObject({
        title: labelSchema.optional(),
        outcomes: z
          .record(
            z.string(),
            z.strictObject({
              title: labelSchema.optional(),
              body: copySchema.optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
  /** A reading's words by its id: its title, its bands' and axes' titles by
   * id, and its lines by row and column. */
  readings: z
    .record(
      z.string(),
      z.strictObject({
        title: labelSchema.optional(),
        unclear: labelSchema.optional(),
        bands: z.record(z.string(), labelSchema).optional(),
        axes: z.record(z.string(), labelSchema).optional(),
        lines: z
          .record(z.string(), z.record(z.string(), copySchema))
          .optional(),
      }),
    )
    .optional(),
});
export type FormTranslation = z.output<FormTranslationSchema>;

type FormStepSchema = z.ZodObject<
  {
    id: z.ZodOptional<z.ZodString>;
    title: z.ZodOptional<z.ZodString>;
    intro: z.ZodOptional<z.ZodString>;
    fields: z.ZodArray<FormFieldSchema>;
  },
  z.core.$strict
>;
type FormObjectSchema = z.ZodObject<
  {
    id: z.ZodString;
    target: z.ZodString;
    path: z.ZodOptional<z.ZodString>;
    privacy: z.ZodOptional<z.ZodString>;
    title: z.ZodString;
    pageTitle: z.ZodOptional<z.ZodString>;
    intro: z.ZodOptional<z.ZodString>;
    submitLabel: z.ZodDefault<z.ZodString>;
    thanks: z.ZodDefault<
      z.ZodObject<
        {
          title: z.ZodString;
          body: z.ZodOptional<z.ZodString>;
          showResults: z.ZodDefault<z.ZodBoolean>;
        },
        z.core.$strict
      >
    >;
    steps: z.ZodArray<FormStepSchema>;
    notify: z.ZodDefault<
      z.ZodObject<
        {
          enabled: z.ZodDefault<z.ZodBoolean>;
          title: z.ZodOptional<z.ZodString>;
        },
        z.core.$strict
      >
    >;
    scoring: z.ZodOptional<FormScoringSchema>;
    report: z.ZodOptional<FormReportSchema>;
    translations: z.ZodOptional<
      z.ZodRecord<typeof languageTagSchema, FormTranslationSchema>
    >;
  },
  z.core.$strict
>;
/** A form as its content holds it: the entity id is its id, the body its intro. */
type FormFrontmatterSchema = z.ZodObject<
  Omit<FormObjectSchema["shape"], "id" | "intro">,
  z.core.$strict
>;

const stepSchema: FormStepSchema = z.strictObject({
  /** What its translations know it by; a step without one is known by its
   * place, `step-1` for the first. */
  id: slugSchema.optional(),
  title: shownLabelSchema.optional(),
  /** What the step says before its fields. */
  intro: shownCopySchema.optional(),
  fields: z
    .array(formFieldSchema)
    .min(1)
    .max(50)
    .meta({ translationKey: "id" }),
});
type FormReportSchema = z.ZodObject<
  { instructions: z.ZodString },
  z.core.$strict
>;
/** A report written from each submission, for a target that writes them. */
const reportSchema: FormReportSchema = z.strictObject({
  /** How the owner wants it written, in their own words: what it covers,
   * how each result is read, and its tone. */
  instructions: z
    .string()
    .trim()
    .min(1)
    .max(20000)
    // Long prose: Studio edits it as text, not on one line.
    .meta({ studioWidget: "text" }),
});
export const formObjectSchema: FormObjectSchema = z.strictObject({
  id: slugSchema,
  /** The entity type its submissions become; its package stores them. */
  target: slugSchema,
  /** Where the site serves it; its thanks page is beneath it. */
  path: pathSchema.optional(),
  /** The site's privacy page, linked in the small print under the form. */
  privacy: pathSchema.optional(),
  /** Visible copy may name the site's owner as `{owner}`. */
  title: shownLabelSchema,
  /** The page's title in the browser and the site; the form's title by default. */
  pageTitle: shownLabelSchema.optional(),
  intro: shownCopySchema.optional(),
  submitLabel: shownLabelSchema.default("Send"),
  thanks: z
    .strictObject({
      title: shownLabelSchema,
      body: shownCopySchema.optional(),
      /** Whether a scored form shows the visitor their results here. */
      showResults: z.boolean().default(true),
    })
    .default({ title: "Thank you", showResults: true }),
  steps: z.array(stepSchema).min(1).max(20).meta({ translationKey: "id" }),
  notify: z
    .strictObject({
      /** Whether a submission emails the owner. */
      enabled: z.boolean().default(true),
      title: labelSchema.optional(),
    })
    .default({ enabled: true }),
  scoring: scoringSchema.optional(),
  report: reportSchema.optional(),
  // Legacy: the translations block, moved to language versions on load; removed with form-translations-block (docs/legacy-code-inventory.json).
  /** Its words in other languages, as forms kept them before language
   * versions: read, served and moved to versions, never edited. */
  translations: z
    .record(languageTagSchema, translationSchema)
    .optional()
    .meta({ studioWidget: "hidden" }),
});

export const formFrontmatterSchema: FormFrontmatterSchema =
  formObjectSchema.omit({ id: true, intro: true });
export type FormFrontmatter = z.output<FormFrontmatterSchema>;

export type FormDefinitionInput = z.input<FormObjectSchema>;
type ParsedForm = z.output<FormObjectSchema>;
type ParsedStep = ParsedForm["steps"][number];
export type FormDefinition = Omit<
  ParsedForm,
  "path" | "pageTitle" | "notify" | "steps"
> & {
  /** Every step known by its id, its place's when it states none. */
  steps: Array<ParsedStep & { id: string }>;
  path: string;
  pageTitle: string;
  notify: { enabled: boolean; title: string };
};

export const formDefinitionSchema: z.ZodType<
  FormDefinition,
  FormDefinitionInput
> = formObjectSchema
  .superRefine((form, context) => {
    const ids = form.steps.flatMap((step) => step.fields.map((f) => f.id));
    if (new Set(ids).size !== ids.length)
      context.addIssue({
        code: "custom",
        path: ["steps"],
        message: "Each field needs its own id",
      });
    const dimensions = new Map(
      (form.scoring?.dimensions ?? []).map((dimension) => [
        dimension.id,
        new Set(dimension.outcomes.map((outcome) => outcome.id)),
      ]),
    );
    const fieldsById = new Map(
      form.steps
        .flatMap((step) => step.fields)
        .map((field) => [field.id, field]),
    );
    for (const message of form.scoring
      ? scoringIssues(form.scoring, new Set(fieldsById.keys()))
      : [])
      context.addIssue({ code: "custom", path: ["scoring"], message });
    for (const [language, translation] of Object.entries(
      form.translations ?? {},
    )) {
      const issue = (message: string): void =>
        context.addIssue({
          code: "custom",
          path: ["translations", language],
          message,
        });
      if ((translation.steps?.length ?? 0) > form.steps.length)
        issue("It translates more steps than the form has");
      for (const [id, field] of Object.entries(translation.fields ?? {})) {
        const asked = fieldsById.get(id);
        if (!asked)
          issue(`It translates a field "${id}" the form does not have`);
        for (const value of Object.keys(field.options ?? {}))
          if (
            !asked ||
            !("options" in asked) ||
            !asked.options.some((option) => option.value === value)
          )
            issue(
              `It translates an option "${id}/${value}" the form does not have`,
            );
      }
      for (const [id, dimension] of Object.entries(
        translation.dimensions ?? {},
      )) {
        const outcomes = dimensions.get(id);
        if (!outcomes)
          issue(`It translates a dimension "${id}" the form does not score`);
        for (const outcome of Object.keys(dimension.outcomes ?? {}))
          if (!outcomes?.has(outcome))
            issue(
              `It translates an outcome "${id}/${outcome}" the form does not have`,
            );
      }
      for (const message of readingWordsIssues(
        form.scoring,
        translation.readings ?? {},
      ))
        issue(message);
    }
    for (const field of form.steps.flatMap((step) => step.fields)) {
      if (!("options" in field)) continue;
      for (const score of field.options.flatMap(
        (option) => option.scores ?? [],
      ))
        if (!dimensions.get(score.dimension)?.has(score.outcome))
          context.addIssue({
            code: "custom",
            path: ["steps"],
            message: `"${field.id}" counts towards "${score.dimension}/${score.outcome}", which the form does not score`,
          });
      const values = field.options.map((option) => option.value);
      if (new Set(values).size !== values.length)
        context.addIssue({
          code: "custom",
          path: ["steps"],
          message: `Each option of "${field.id}" needs its own value`,
        });
      if (
        "max" in field &&
        field.max !== undefined &&
        field.max > values.length
      )
        context.addIssue({
          code: "custom",
          path: ["steps"],
          message: `"${field.id}" allows more choices than it offers`,
        });
    }
  })
  .transform((form): FormDefinition => ({
    ...form,
    steps: form.steps.map((step, index) => ({
      ...step,
      id: step.id ?? `step-${index + 1}`,
    })),
    path: form.path ?? `/forms/${form.id}`,
    pageTitle: form.pageTitle ?? form.title,
    notify: {
      enabled: form.notify.enabled,
      title: form.notify.title ?? `New submission: ${form.title}`,
    },
  }));

export type { FormDimension, FormOutcome } from "./scoring";

/** Every field of a form, in the order its steps ask them. */
export function formFields(form: FormDefinition): FormField[] {
  return form.steps.flatMap((step) => step.fields);
}
