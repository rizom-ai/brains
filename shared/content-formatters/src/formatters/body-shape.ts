import type { BodyShape } from "@brains/utils/unkept-text";
import type { FieldMapping } from "./field-mappings";

/**
 * What a structured body takes at each of its headings, in a person's
 * words, from the mappings that lay it out: what a refused text is told.
 */

const named = (labels: readonly string[]): string =>
  labels.map((label) => `“${label}”`).join(", ");

const isText = ({ type }: FieldMapping): boolean =>
  type === "string" || type === "number";

/** The one field whose text stands under its group's heading as it is. */
export function proseField(
  mappings: readonly FieldMapping[],
): FieldMapping | undefined {
  const prose = mappings.filter(
    (mapping) => isText(mapping) && mapping.line !== true,
  );
  return prose.length === 1 ? prose[0] : undefined;
}

/** What a group of fields takes under its own heading. */
export function groupAccepts(
  heading: string,
  mappings: readonly FieldMapping[],
): string {
  const lines = mappings.filter(({ line }) => line === true);
  const prose = proseField(mappings);
  const headed = mappings.filter(
    (mapping) => mapping.line !== true && mapping !== prose,
  );
  const parts = [
    ...(prose ? ["text"] : []),
    ...(lines.length > 0
      ? [
          `lines such as ${named(lines.map(({ label }) => `- **${label}:** …`))}`,
        ]
      : []),
    ...(headed.length > 0
      ? [`text under ${named(headed.map(({ label }) => label))}`]
      : []),
  ];
  return `“${heading}” takes ${parts.join(", or ")}.`;
}

/** What a body, or a text above its first heading, is told. */
export function bodyAccepts(mappings: readonly FieldMapping[]): string {
  return `Write it under ${named(mappings.map(({ label }) => label))}.`;
}

function sectionAccepts(
  heading: string,
  mapping: FieldMapping,
  depth: number,
  below: readonly string[],
): string | undefined {
  const [inner, ...deeper] = below;
  const marks = "#".repeat(depth + 1);
  switch (mapping.type) {
    case "string":
      return `“${heading}” takes text.`;
    case "number":
      return `“${heading}” takes a number.`;
    case "custom":
      return undefined;
    case "object":
      return fieldsAccept(heading, mapping.children ?? [], depth + 1, below);
    case "record":
      if (inner === undefined)
        return `“${heading}” takes entries, each under its own ${marks} heading.`;
      return mapping.valueMappings
        ? fieldsAccept(inner, mapping.valueMappings, depth + 2, deeper)
        : `“${inner}” takes text.`;
    case "array": {
      if (mapping.itemType !== "object" || !mapping.itemMappings)
        return `“${heading}” takes a list, each item on a line that starts with “- ”.`;
      const { itemTitle } = mapping;
      if (inner === undefined)
        return itemTitle === undefined
          ? `“${heading}” takes entries, each under its own heading, such as “${marks} ${mapping.itemLabel ?? mapping.label} 1”.`
          : `“${heading}” takes entries, each under its own ${marks} heading.`;
      return fieldsAccept(
        inner,
        mapping.itemMappings.filter(({ key }) => key !== itemTitle),
        depth + 2,
        deeper,
      );
    }
  }
}

/** What fields take under `heading`, or under the one of theirs `below` names. */
function fieldsAccept(
  heading: string,
  mappings: readonly FieldMapping[],
  depth: number,
  below: readonly string[],
): string | undefined {
  const [inner, ...deeper] = below;
  const mapping = labelled(mappings, inner);
  return inner !== undefined && mapping
    ? sectionAccepts(inner, mapping, depth, deeper)
    : groupAccepts(heading, mappings);
}

function labelled(
  mappings: readonly FieldMapping[],
  heading: string | undefined,
): FieldMapping | undefined {
  const label = heading?.trim().toLowerCase();
  return mappings.find((mapping) => mapping.label.toLowerCase() === label);
}

/** Every label a body's mappings name, and the words its numbered headings open with. */
function layoutWords(mappings: readonly FieldMapping[]): {
  labels: string[];
  numbered: string[];
} {
  return mappings.reduce<{ labels: string[]; numbered: string[] }>(
    (words, mapping) => {
      const inner = layoutWords([
        ...(mapping.children ?? []),
        ...(mapping.itemMappings ?? []),
        ...(mapping.valueMappings ?? []),
      ]);
      return {
        labels: [...words.labels, mapping.label, ...inner.labels],
        numbered: [
          ...words.numbered,
          ...(mapping.itemMappings
            ? // The sectioned layout numbers a list's label without its `s`.
              [
                mapping.itemLabel ?? mapping.label,
                mapping.label,
                mapping.label.slice(0, -1),
              ]
            : []),
          ...inner.numbered,
        ],
      };
    },
    { labels: [], numbered: [] },
  );
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*$/u;
const NUMBERED = /^(.*) \d+$/u;
/** A heading written as a line over dashes or equals signs. */
const UNDERLINED = /^(\S.*)\n {0,3}(=+|-+)[ \t]*$/u;
/** The comment a body template marks an empty section with. */
const PLACEHOLDER = /^<!-- Write your .* here -->$/u;

/**
 * A body's shape from the mappings that lay it out. Its layout is its title
 * line, its labels, the numbered headings of its lists and the placeholders
 * of its template: what either layout states otherwise than the other.
 */
export function bodyShapeOf(
  title: string,
  mappings: readonly FieldMapping[],
): Required<BodyShape> {
  const words = layoutWords(mappings);
  const labels = new Set(words.labels.map((label) => label.toLowerCase()));
  const numbered = new Set(words.numbered.map((label) => label.toLowerCase()));
  return {
    accepts: (under): string | undefined => {
      const [heading, ...below] = under;
      const mapping = labelled(mappings, heading);
      return heading !== undefined && mapping
        ? sectionAccepts(heading, mapping, 2, below)
        : bodyAccepts(mappings);
    },
    isLayout: ({ under, text }): boolean => {
      if (PLACEHOLDER.test(text.trim())) return true;
      const line = text.replace(
        UNDERLINED,
        (_, title: string, rule: string) =>
          `${rule.startsWith("=") ? "#" : "##"} ${title}`,
      );
      const [, marks = "", written = ""] = HEADING.exec(line) ?? [];
      const heading = written.toLowerCase();
      if (marks.length === 1)
        return under.length === 0 && heading === title.toLowerCase();
      return (
        marks !== "" &&
        (labels.has(heading) || numbered.has(NUMBERED.exec(heading)?.[1] ?? ""))
      );
    },
  };
}
