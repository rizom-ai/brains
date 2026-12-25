import type { AuthAccountRole } from "@brains/contracts";
import { slugify, truncateSlug } from "@brains/utils/string-utils";

const audiences = [
  { value: "public", label: "Public · Everyone" },
  { value: "shared", label: "Shared · Trusted and admins" },
  { value: "restricted", label: "Restricted · Admins only" },
] as const;

export function noteAudienceLabel(value: unknown): string | undefined {
  return audiences.find((option) => option.value === value)?.label;
}

/** Who a person may let read a new entry; `noPublic` without the right to publish it. */
export function noteAudiences(
  role: AuthAccountRole,
  noPublic = false,
): readonly { value: string; label: string }[] {
  return audiences.filter(
    ({ value }) =>
      (value === "public" && !noPublic) ||
      (value !== "public" && role === "admin") ||
      (value === "shared" && role !== "public"),
  );
}

const WORDS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

/** Small counts read as words, larger ones as figures. */
function count(value: number): string {
  return WORDS[value] ?? String(value);
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The sentence Home opens on: how much needs the person, and how many drafts
 * wait, so a calm day reads as calm.
 */
export function homeSentence(input: { needs: number; drafts: number }): string {
  const needs =
    input.needs === 0
      ? "Nothing needs you"
      : `${capitalized(count(input.needs))} ${input.needs === 1 ? "thing needs" : "things need"} you`;
  const drafts =
    input.drafts === 0
      ? ""
      : `, and ${count(input.drafts)} ${input.drafts === 1 ? "draft is" : "drafts are"} waiting`;
  return `${needs}${drafts}.`;
}

/** The day Home was composed, as the person reads dates. */
export function homeDate(
  iso: string,
  locale?: string,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(timeZone ? { timeZone } : {}),
  })
    .format(new Date(iso))
    .replace(",", "");
}

/**
 * A short first line becomes a heading. Leave prose as Markdown: the note
 * codec derives its title without needing a second copy of the paragraph.
 */
export function noteFromText(
  text: string,
): { slug: string; title: string; body: string } | null {
  const body = text.trim();
  const [firstLine = "", ...lines] = body.split("\n");
  const title = firstLine.trim();
  const slug = truncateSlug(slugify(title), 80);
  if (!slug) return null;
  const characters = Array.from(title);
  if (characters.length > 120) {
    return {
      slug,
      title: `${characters.slice(0, 119).join("").trimEnd()}…`,
      body,
    };
  }
  const rest = lines.join("\n").trim();
  return { slug, title, body: rest ? `# ${title}\n\n${rest}` : `# ${title}` };
}
