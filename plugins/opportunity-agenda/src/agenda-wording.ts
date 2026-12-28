import { truncateText } from "@brains/utils/string-utils";
import type { AgendaRow } from "./agenda-schemas";

/**
 * A record's text is as long as whoever wrote it made it, and Studio refuses
 * a whole page for one text past its bound: each is shortened to the line it
 * stands on. The record's own page shows it in full.
 */
export const LINE_LENGTH = 200;
export const LABEL_LENGTH = 160;
export const DESCRIPTION_LENGTH = 1000;

export function short(text: string, length: number): string {
  // The dots that mark the cut count too.
  return text.length <= length ? text : truncateText(text, length - 3);
}

export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Suggested: go for it", toned as the call it makes. */
export function suggestionBadge(
  suggestion: NonNullable<AgendaRow["suggestion"]>,
): {
  label: string;
  tone: "good" | "error";
} {
  return suggestion.call === "go"
    ? { label: "Suggested: go for it", tone: "good" }
    : { label: "Suggested: pass", tone: "error" };
}

/** The row's date, and the call prepared for it. */
export function rowBadges(
  row: Pick<AgendaRow, "when" | "suggestion">,
): { label: string; tone?: "good" | "warn" | "error" }[] {
  return [
    ...(row.when
      ? [
          {
            label: row.when.label,
            ...(row.when.tone ? { tone: row.when.tone } : {}),
          },
        ]
      : []),
    ...(row.suggestion ? [suggestionBadge(row.suggestion)] : []),
  ];
}
