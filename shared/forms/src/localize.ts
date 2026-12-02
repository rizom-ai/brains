import { localize } from "@brains/utils/translatable";
import { z } from "@brains/utils/zod";
import {
  formDefinitionSchema,
  formObjectSchema,
  type FormDefinition,
  type FormTranslation,
} from "./definition";

/** A form's language versions by language tag: each its translated texts
 * in the form's shape (see docs/plans/translations.md). */
export type FormVersions = Readonly<Record<string, unknown>>;

/**
 * The form as it is served in a language: at `/<lang>/<path>`, each text its
 * version gives and every other as written. A page title the form leaves to
 * its title follows the translated title. Throws when the version's words
 * break the form's own rules, such as a label longer than a label may be.
 */
export function localizeForm(
  form: FormDefinition,
  language: string,
  version: unknown,
): FormDefinition {
  const translated = formDefinitionSchema.parse(
    localize(formObjectSchema, form, version),
  );
  const ownPageTitle = form.pageTitle !== form.title;
  return {
    ...translated,
    path: `/${language.toLowerCase()}${form.path}`,
    pageTitle:
      ownPageTitle || translated.pageTitle !== form.pageTitle
        ? translated.pageTitle
        : translated.title,
  };
}

// Legacy: reads a form's translations block as language versions; removed with form-translations-block (docs/legacy-code-inventory.json).

function present<T extends Record<string, unknown>>(item: T): T | undefined {
  return Object.values(item).some((value) => value !== undefined)
    ? item
    : undefined;
}

/** One language's words from the old block, as that language's version. */
function versionOf(
  form: FormDefinition,
  words: FormTranslation,
): Record<string, unknown> {
  const steps = form.steps.flatMap((step, index) => {
    const placed = words.steps?.[index];
    const fields = step.fields.flatMap((field) => {
      const given = words.fields?.[field.id];
      if (!given) return [];
      const options =
        "options" in field && given.options
          ? Object.entries(given.options).map(([value, label]) => ({
              value,
              label,
            }))
          : undefined;
      return [{ id: field.id, label: given.label, options }];
    });
    const item = present({
      title: placed?.title,
      intro: placed?.intro,
      fields: fields.length > 0 ? fields : undefined,
    });
    return item ? [{ id: step.id, ...item }] : [];
  });
  const dimensions = Object.entries(words.dimensions ?? {}).map(
    ([id, given]) => ({
      id,
      title: given.title,
      outcomes: given.outcomes
        ? Object.entries(given.outcomes).map(([outcome, text]) => ({
            id: outcome,
            title: text.title,
            body: text.body,
          }))
        : undefined,
    }),
  );
  const readings = Object.entries(words.readings ?? {}).map(([id, given]) => ({
    id,
    title: given.title,
    unclear: given.unclear === undefined ? undefined : { title: given.unclear },
    bands: given.bands
      ? Object.entries(given.bands).map(([band, title]) => ({
          id: band,
          title,
        }))
      : undefined,
    axes: given.axes
      ? Object.entries(given.axes).map(([axis, title]) => ({ id: axis, title }))
      : undefined,
    lines: given.lines,
  }));
  const scoring = present({
    dimensions: dimensions.length > 0 ? dimensions : undefined,
    readings: readings.length > 0 ? readings : undefined,
  });
  return withoutUndefined({
    title: words.title,
    pageTitle: words.pageTitle,
    intro: words.intro,
    submitLabel: words.submitLabel,
    thanks: words.thanks ? present({ ...words.thanks }) : undefined,
    steps: steps.length > 0 ? steps : undefined,
    scoring,
  });
}

/** A plain record with every undefined key left out, at every depth. */
function withoutUndefined(
  value: Record<string, unknown>,
): Record<string, unknown> {
  return z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(JSON.stringify(value)));
}

/** The versions a form's old translations block holds, by language. */
export function legacyFormVersions(
  form: FormDefinition,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(form.translations ?? {}).map(([language, words]) => [
      language,
      versionOf(form, words),
    ]),
  );
}

/** A form's versions: those stored, and any its old block still holds in a
 * language with none stored. */
export function formVersionsOf(
  form: FormDefinition,
  stored: FormVersions,
): FormVersions {
  return { ...legacyFormVersions(form), ...stored };
}
