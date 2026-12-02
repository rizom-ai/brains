import type { FormReadingDefinition, FormReadingWords } from "./scoring";
import type { FormDefinition, FormField, FormTranslation } from "./definition";
import { languageEntry } from "@brains/utils/language-entry";

/** The languages a form is served in besides the one it is written in. */
export function formLanguages(form: FormDefinition): string[] {
  return Object.keys(form.translations ?? {});
}

function localizeField(
  field: FormField,
  translation: NonNullable<FormTranslation["fields"]>[string] | undefined,
): FormField {
  if (!translation) return field;
  const label = translation.label ?? field.label;
  if (!("options" in field)) return { ...field, label };
  return {
    ...field,
    label,
    options: field.options.map((option) => ({
      ...option,
      label: translation.options?.[option.value] ?? option.label,
    })),
  };
}

/**
 * The form as it is served in a language: at `/<lang>/<path>`, each string
 * the translation gives in that language and every other as written. A
 * language the form has no translation for is the form itself.
 */
export function localizeForm(
  form: FormDefinition,
  language: string,
): FormDefinition {
  const translation = languageEntry(form.translations, language);
  if (!translation) return form;
  return {
    ...form,
    path: `/${language.toLowerCase()}${form.path}`,
    title: translation.title ?? form.title,
    pageTitle: translation.pageTitle ?? translation.title ?? form.pageTitle,
    intro: translation.intro ?? form.intro,
    submitLabel: translation.submitLabel ?? form.submitLabel,
    thanks: {
      ...form.thanks,
      title: translation.thanks?.title ?? form.thanks.title,
      body: translation.thanks?.body ?? form.thanks.body,
    },
    steps: form.steps.map((step, index) => ({
      ...step,
      title: translation.steps?.[index]?.title ?? step.title,
      intro: translation.steps?.[index]?.intro ?? step.intro,
      fields: step.fields.map((field) =>
        localizeField(field, translation.fields?.[field.id]),
      ),
    })),
    ...(form.scoring
      ? {
          scoring: {
            ...form.scoring,
            dimensions: form.scoring.dimensions.map((dimension) => {
              const words = translation.dimensions?.[dimension.id];
              return {
                ...dimension,
                title: words?.title ?? dimension.title,
                outcomes: dimension.outcomes.map((outcome) => ({
                  ...outcome,
                  title: words?.outcomes?.[outcome.id]?.title ?? outcome.title,
                  body: words?.outcomes?.[outcome.id]?.body ?? outcome.body,
                })),
              };
            }),
            ...(form.scoring.readings
              ? {
                  readings: form.scoring.readings.map((reading) =>
                    localizeReading(
                      reading,
                      translation.readings?.[reading.id],
                    ),
                  ),
                }
              : {}),
          },
        }
      : {}),
  };
}

/** Titles by id, each the translation's where it gives one. */
function titled<T extends { id: string; title: string }>(
  items: readonly T[],
  words: Record<string, string> | undefined,
): T[] {
  return items.map((item) => ({
    ...item,
    title: words?.[item.id] ?? item.title,
  }));
}

function localizeReading(
  reading: FormReadingDefinition,
  words: FormReadingWords | undefined,
): FormReadingDefinition {
  if (!words) return reading;
  const title = words.title ?? reading.title;
  switch (reading.kind) {
    case "similarity":
      return {
        ...reading,
        title,
        ...(reading.bands ? { bands: titled(reading.bands, words.bands) } : {}),
        ...(reading.unclear
          ? {
              unclear: {
                ...reading.unclear,
                title: words.unclear ?? reading.unclear.title,
              },
            }
          : {}),
      };
    case "lookup":
      return {
        ...reading,
        title,
        ...(reading.bands ? { bands: titled(reading.bands, words.bands) } : {}),
        ...(reading.lines || words.lines
          ? {
              lines: Object.fromEntries(
                [
                  ...new Set([
                    ...Object.keys(reading.lines ?? {}),
                    ...Object.keys(words.lines ?? {}),
                  ]),
                ].map((row) => [
                  row,
                  { ...reading.lines?.[row], ...words.lines?.[row] },
                ]),
              ),
            }
          : {}),
      };
    case "profile":
      return { ...reading, title, axes: titled(reading.axes, words.axes) };
  }
}
