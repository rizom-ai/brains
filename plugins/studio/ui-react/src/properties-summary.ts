import type { FieldDescriptor } from "./api";

const SHOWN = 4;

/**
 * An entry's properties in one line, under the closed Properties: the fields
 * a person sees, in order, all of them up to four, else the first three and
 * how many more. Fields kept off the form are never named.
 */
export function propertiesSummary(
  fields: readonly Pick<FieldDescriptor, "label" | "widget">[],
): string {
  const seen = fields
    .filter((field) => field.widget !== "hidden")
    .map((field) => field.label);
  if (seen.length <= SHOWN) return seen.join(" · ");
  return [
    ...seen.slice(0, SHOWN - 1),
    `and ${seen.length - (SHOWN - 1)} more`,
  ].join(" · ");
}
