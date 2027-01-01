import {
  StructuredContentFormatter,
  type FieldMapping,
} from "@brains/content-formatters";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import type { BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import { quizResultFrontmatterSchema } from "./schema";

// Legacy: also reads the header form written before 0.2.0-alpha.760; removed with stored-form-old-headers (docs/legacy-code-inventory.json).

/*
 * A quiz result's next stored form (docs/external-plugin-authoring.md, The stored format): what
 * was answered and shown moves from the header to the body, under
 * "## Results" and "## Answers". A result is headed by its title, its
 * dimension and outcome labeled lines; an answer is headed by its question,
 * its field a labeled line, and what was given under it: its text, or the
 * choices as a list. What every outcome scored is under "## Scores": a
 * dimension headed by its title, each outcome a line of its title and points.
 * The readings taken are under "## Readings": each headed by its title, its
 * id, value and band labeled lines, a profile's dimension labeled and each
 * axis a line of its title and value, and a lookup's line under them.
 * The report written from it, when its quiz asks for one, is last, under
 * "## Report", its own headings two levels deeper so they never read as the
 * result's sections.
 */

const BODY_KEYS: ReadonlySet<string> = new Set([
  "results",
  "scores",
  "readings",
  "answers",
  "reportText",
]);
const HEADING = /^(#{1,6})(?=\s)/gmu;
/** How much deeper the report's headings sit inside its section. */
const REPORT_DEPTH = 2;

/** The report as its section holds it: each heading two levels deeper, so
 * none is a section of the result. */
function formatReport(value: unknown): string {
  return z
    .string()
    .parse(value)
    .replace(HEADING, (hashes: string) =>
      "#".repeat(Math.min(hashes.length + REPORT_DEPTH, 6)),
    );
}

/** The report as written, its headings back at their own level. */
function parseReport(text: string): string {
  return text
    .trim()
    .replace(HEADING, (hashes: string) =>
      "#".repeat(Math.max(hashes.length - REPORT_DEPTH, 1)),
    );
}
const SCORE_LINE = /^- (.*): (\d+(?:\.\d+)?)$/u;
const AXIS_LINE = /^- (.*): (-?\d+(?:\.\d+)?)$/u;
const LABELED_LINE = /^- \*\*(Reading|Of|Value|Band|Band title):\*\* (.*)$/u;
const FIELD_LINE = /^- \*\*Field:\*\* (.+)$/u;
const LIST_ITEM = /^- /u;

const answerSchema = z.object({
  field: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.array(z.string())]),
});

/** Text that would read back as a list escapes its first marker. */
function answerText(value: string): string {
  const lines = value.split("\n").filter((line) => line.trim() !== "");
  return lines.length > 0 && lines.every((line) => LIST_ITEM.test(line))
    ? `\\${value}`
    : value;
}

const scoreSchema = z.object({
  title: z.string(),
  outcomes: z.array(z.object({ title: z.string(), points: z.number() })),
});

function formatScores(value: unknown): string {
  return z
    .array(scoreSchema)
    .parse(value)
    .map((score) =>
      [
        `### ${score.title}`,
        score.outcomes
          .map((outcome) => `- ${outcome.title}: ${outcome.points}`)
          .join("\n"),
      ].join("\n\n"),
    )
    .join("\n\n");
}

function parseScores(text: string): unknown[] {
  return `\n${text}`
    .split(/\n### /u)
    .slice(1)
    .map((item) => {
      const [title = "", ...rest] = item.split("\n");
      return {
        title: title.trim(),
        outcomes: rest.flatMap((line) => {
          const [, outcome, points] = SCORE_LINE.exec(line.trim()) ?? [];
          return outcome !== undefined && points !== undefined
            ? [{ title: outcome, points: Number(points) }]
            : [];
        }),
      };
    });
}

const readingSchema = z.object({
  reading: z.string(),
  title: z.string(),
  of: z.string().optional(),
  value: z.number().optional(),
  band: z.string().optional(),
  bandTitle: z.string().optional(),
  line: z.string().optional(),
  axes: z.array(z.object({ title: z.string(), value: z.number() })).optional(),
});

function formatReadings(value: unknown): string {
  return z
    .array(readingSchema)
    .parse(value)
    .map((reading) => {
      const labeled = [
        `- **Reading:** ${reading.reading}`,
        ...(reading.of === undefined ? [] : [`- **Of:** ${reading.of}`]),
        ...(reading.value === undefined
          ? []
          : [`- **Value:** ${reading.value}`]),
        ...(reading.band === undefined ? [] : [`- **Band:** ${reading.band}`]),
        ...(reading.bandTitle === undefined
          ? []
          : [`- **Band title:** ${reading.bandTitle}`]),
      ].join("\n");
      return [
        `### ${reading.title}`,
        labeled,
        ...(reading.axes && reading.axes.length > 0
          ? [
              reading.axes
                .map((axis) => `- ${axis.title}: ${axis.value}`)
                .join("\n"),
            ]
          : []),
        ...(reading.line === undefined ? [] : [answerText(reading.line)]),
      ].join("\n\n");
    })
    .join("\n\n");
}

const LABELS: Record<
  string,
  "reading" | "of" | "value" | "band" | "bandTitle"
> = {
  Reading: "reading",
  Of: "of",
  Value: "value",
  Band: "band",
  "Band title": "bandTitle",
};

function parseReadings(text: string): unknown[] {
  return `\n${text}`
    .split(/\n### /u)
    .slice(1)
    .map((item) => {
      const [title = "", ...rest] = item.split("\n");
      const blocks = rest
        .join("\n")
        .trim()
        .split(/\n{2,}/u);
      const fields: Record<string, unknown> = { title: title.trim() };
      const axes: { title: string; value: number }[] = [];
      const prose: string[] = [];
      for (const block of blocks) {
        const lines = block.split("\n");
        if (lines.every((line) => LABELED_LINE.test(line)))
          for (const line of lines) {
            const [, label = "", given = ""] = LABELED_LINE.exec(line) ?? [];
            const key = LABELS[label];
            if (key) fields[key] = key === "value" ? Number(given) : given;
          }
        else if (lines.every((line) => AXIS_LINE.test(line)))
          for (const line of lines) {
            const [, axis = "", given = ""] = AXIS_LINE.exec(line) ?? [];
            axes.push({ title: axis, value: Number(given) });
          }
        else prose.push(block);
      }
      return {
        ...fields,
        ...(axes.length > 0 ? { axes } : {}),
        ...(prose.length > 0
          ? { line: prose.join("\n\n").replace(/^\\(?=- )/u, "") }
          : {}),
      };
    });
}

function formatAnswers(value: unknown): string {
  return z
    .array(answerSchema)
    .parse(value)
    .map((answer) =>
      [
        `### ${answer.label}`,
        `- **Field:** ${answer.field}`,
        Array.isArray(answer.value)
          ? answer.value.map((choice) => `- ${choice}`).join("\n")
          : answerText(answer.value),
      ].join("\n\n"),
    )
    .join("\n\n");
}

function parseAnswers(text: string): unknown[] {
  return `\n${text}`
    .split(/\n### /u)
    .slice(1)
    .map((item) => {
      const [label = "", ...rest] = item.split("\n");
      const lines = rest.join("\n").trim().split("\n");
      const field = FIELD_LINE.exec(lines[0] ?? "")?.[1]?.trim();
      const given = lines.slice(1).join("\n").trim();
      const choices = given.split("\n");
      const value =
        given.length > 0 && choices.every((line) => LIST_ITEM.test(line))
          ? choices.map((line) => line.slice(2))
          : given.replace(/^\\(?=- )/u, "");
      return { field, label: label.trim(), value };
    });
}

const bodySchema = quizResultFrontmatterSchema.pick({
  results: true,
  scores: true,
  readings: true,
  answers: true,
  reportText: true,
});

const bodyMappings: FieldMapping[] = [
  {
    key: "results",
    label: "Results",
    type: "array",
    itemType: "object",
    itemTitle: "title",
    itemMappings: [
      { key: "title", label: "Title", type: "string" },
      { key: "dimension", label: "Dimension", type: "string", line: true },
      { key: "outcome", label: "Outcome", type: "string", line: true },
      {
        key: "outcomeTitle",
        label: "Outcome title",
        type: "string",
        line: true,
      },
      { key: "secondary", label: "Secondary", type: "string", line: true },
      {
        key: "secondaryTitle",
        label: "Secondary title",
        type: "string",
        line: true,
      },
    ],
  },
  {
    key: "scores",
    label: "Scores",
    type: "custom",
    formatter: formatScores,
    parser: parseScores,
  },
  {
    key: "readings",
    label: "Readings",
    type: "custom",
    formatter: formatReadings,
    parser: parseReadings,
  },
  {
    key: "answers",
    label: "Answers",
    type: "custom",
    formatter: formatAnswers,
    parser: parseAnswers,
  },
  {
    key: "reportText",
    label: "Report",
    type: "custom",
    formatter: formatReport,
    parser: parseReport,
  },
];

const bodyFormatter: StructuredContentFormatter<z.output<typeof bodySchema>> =
  new StructuredContentFormatter(bodySchema, {
    title: "Quiz result",
    layout: "compact",
    mappings: bodyMappings,
  });

/** What a result's body takes at each of its headings. */
export const quizResultBodyShape: BodyShape = bodyFormatter.shape;

/** The next form's header: what the result is, without what was answered. */
export const quizResultNextHeaderSchema: z.ZodObject =
  quizResultFrontmatterSchema.omit({
    results: true,
    scores: true,
    readings: true,
    answers: true,
    reportText: true,
  });

/**
 * A stored result in either form with what was answered in its header,
 * as the current form holds it.
 */
export function inCurrentShape(document: {
  readonly content: string;
  readonly frontmatter: Record<string, unknown>;
}): { content: string; frontmatter: Record<string, unknown> } {
  if ([...BODY_KEYS].some((key) => Object.hasOwn(document.frontmatter, key)))
    return { content: document.content, frontmatter: document.frontmatter };
  if (document.content.trim() === "")
    return { content: document.content, frontmatter: document.frontmatter };
  return {
    content: "",
    frontmatter: {
      ...document.frontmatter,
      ...bodyFormatter.parse(document.content),
    },
  };
}

/** A whole document in either form, its header in the current shape. */
export function currentHeaderOf(content: string): Record<string, unknown> {
  const parsed = parseMarkdown(content);
  return inCurrentShape({
    content: parsed.content,
    frontmatter: parsed.frontmatter,
  }).frontmatter;
}

/** A result's next-form header and body, from its current-shape header. */
export function inNextForm(header: Record<string, unknown>): {
  content: string;
  frontmatter: Record<string, unknown>;
} {
  const body = Object.fromEntries(
    Object.entries(header).filter(([key]) => BODY_KEYS.has(key)),
  );
  return {
    // A field write's bare body states the indexed fields alone: what was
    // answered stays as stored.
    content:
      Object.keys(body).length === 0
        ? ""
        : bodyFormatter.format(bodySchema.parse(body)),
    frontmatter: Object.fromEntries(
      Object.entries(header).filter(([key]) => !BODY_KEYS.has(key)),
    ),
  };
}
