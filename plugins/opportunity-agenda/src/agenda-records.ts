import {
  opportunityMetadataSchema,
  suggestionOf,
  type OpportunityMetadata,
  type StatusDate,
} from "@brains/opportunity-pipeline";
import type { EntityContentForm } from "@brains/sdk/internal/entity-runtime";
import { formatShortDate } from "@brains/utils/date";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { formatAmount, parseAmount, sumAmounts } from "./amount";
import type { Faulty, OpenStatus } from "./agenda-schemas";
import { suggestionBasis } from "./suggestion-basis";

export interface Record_ {
  id: string;
  content: string;
  contentHash: string;
  metadata: OpportunityMetadata;
  created: string;
  updated: string;
}

/** The record's metadata as the rules read it; a record that breaks them stays off the agenda. */
export function asRecord(entity: {
  id: string;
  content: string;
  contentHash: string;
  metadata: Record<string, unknown>;
  created: string;
  updated: string;
}): Record_[] {
  const metadata = opportunityMetadataSchema.safeParse(entity.metadata);
  return metadata.success
    ? [
        {
          id: entity.id,
          content: entity.content,
          contentHash: entity.contentHash,
          metadata: metadata.data,
          created: entity.created,
          updated: entity.updated,
        },
      ]
    : [];
}

/** Of a record the rules cannot read, what it can still be found by. */
export function asFaulty(entity: {
  id: string;
  metadata: Record<string, unknown>;
}): Faulty[] {
  if (opportunityMetadataSchema.safeParse(entity.metadata).success) return [];
  const title = entity.metadata["title"];
  return [
    {
      id: entity.id,
      title: typeof title === "string" && title.length > 0 ? title : entity.id,
    },
  ];
}

/** "in 7 days", "today", "3 days late": how far the date is, when it matters. */
export function distance(date: StatusDate): string {
  const days = date.days ?? 0;
  const plural = (n: number): string => `${n} day${n === 1 ? "" : "s"}`;
  if (date.overdue) return ` · ${plural(-days)} late`;
  if (!date.soon) return "";
  return days === 0 ? " · today" : ` · in ${plural(days)}`;
}

/** The date a row shows, toned when late or soon; none when there is none to show. */
export function rowWhen(
  date: StatusDate,
): { label: string; tone?: "warn" | "error" } | undefined {
  if (date.date === undefined) {
    // A decision with no date is one to chase.
    return date.field === "decisionBy"
      ? { label: "no decision date: ask when they decide", tone: "warn" }
      : undefined;
  }
  const prefix = date.field === "deadline" ? "deadline" : "decision by";
  const tone = date.overdue
    ? ("error" as const)
    : date.soon && date.field === "deadline"
      ? ("warn" as const)
      : undefined;
  return {
    label: `${prefix} ${formatShortDate(date.date)}${date.field === "deadline" || date.overdue ? distance(date) : ""}`,
    ...(tone ? { tone } : {}),
  };
}

export function longDate(day: string): string {
  return `${formatShortDate(day)} ${day.slice(0, 4)}`;
}

/** Local entries of a type this brain holds; the rest are only named. */
export function localEntry(
  written: string,
  types: ReadonlySet<string>,
): { type: string; id: string } | undefined {
  const address = parseEntryAddress(written);
  return address && address.brain === undefined && types.has(address.type)
    ? { type: address.type, id: address.id }
    : undefined;
}

export interface Dated {
  record: Record_;
  status: OpenStatus;
  date: StatusDate;
}

/** Soonest first, undated last. */
export function byDate(
  { date: a }: { date?: StatusDate | undefined },
  { date: b }: { date?: StatusDate | undefined },
): number {
  if (a?.date === undefined) return b?.date === undefined ? 0 : 1;
  if (b?.date === undefined) return -1;
  return a.date.localeCompare(b.date);
}

/** Last changed first. */
export function byChanged(a: Record_, b: Record_): number {
  return b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id);
}

export function byTitle(a: Dated, b: Dated): number {
  return a.record.metadata.title.localeCompare(b.record.metadata.title);
}

/** The largest sum first; an amount that is no sum after every one that is. */
export function byAmount(a: Dated, b: Dated): number {
  const value = (entry: Dated): number => {
    const amount = entry.record.metadata.amount;
    return (
      (amount === undefined ? undefined : parseAmount(amount))?.value ?? -1
    );
  };
  return value(b) - value(a);
}

/** Newest first, as the walk takes them. */
export function byNewest(a: Record_, b: Record_): number {
  return b.created.localeCompare(a.created) || a.id.localeCompare(b.id);
}

export function sumsOf(amounts: readonly (string | undefined)[]): string {
  const { sums } = sumAmounts(amounts);
  return sums.length > 0 ? sums.map(formatAmount).join(" + ") : "none";
}

/** A record's prepared call, when it was prepared from what the record says now. */
export function currentSuggestion(
  record: Record_,
  form: EntityContentForm,
): {
  suggestion?: { call: "go" | "pass"; reason: string; fit: string };
} {
  const suggestion = suggestionOf(record.metadata);
  if (!suggestion) return {};
  const basis = suggestionBasis(
    { content: record.content, metadata: record.metadata },
    form,
  );
  return suggestion.suggestionBasis === basis
    ? {
        suggestion: {
          call: suggestion.suggestedCall,
          reason: suggestion.suggestedReason,
          fit: suggestion.suggestedFit,
        },
      }
    : {};
}

/** The call and reason a row shows, when its suggestion is current. */
export function rowSuggestion(
  record: Record_,
  form: EntityContentForm,
): {
  suggestion?: { call: "go" | "pass"; reason: string };
} {
  const { suggestion } = currentSuggestion(record, form);
  return suggestion
    ? { suggestion: { call: suggestion.call, reason: suggestion.reason } }
    : {};
}
