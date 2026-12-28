import type { OperatorCaller } from "@brains/sdk/services";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  permissionToVisibilityScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { EntitySharingTarget } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { utcDay } from "./model";

type DatedEntrySchema = z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  title: z.ZodString;
  label: z.ZodString;
  field: z.ZodString;
  day: z.ZodISODate;
  status: z.ZodOptional<z.ZodString>;
  overdue: z.ZodBoolean;
}>;

/** One date another entry holds, as the calendar's readers are told it. */
export const datedEntrySchema: DatedEntrySchema = z.object({
  entityType: z.string().describe("The type of the entry that holds the date"),
  id: z.string().describe("The entry's id, to read or change it"),
  title: z.string(),
  label: z.string().describe("What the day is to it: Due, Deadline, Decision"),
  field: z.string().describe("The entry's field that holds the day"),
  day: z.iso.date(),
  status: z.string().optional(),
  overdue: z
    .boolean()
    .describe("Whether the day has passed while the entry still waits for it"),
});
export type DatedEntry = z.output<DatedEntrySchema>;

/** Days, the last one included. */
export interface Days {
  readonly first: string;
  readonly last: string;
}

/** How many records with one kind of date are read for one stretch of time. */
const READ_LIMIT = 1_000;
/** Past this many months a window is read a year at a time. */
const MONTHS_APART = 4;

type Runtime = Pick<
  ServiceRuntime,
  "auth" | "entityReads" | "entityShapes" | "groupRecords"
>;
type TypeDates = NonNullable<
  ReturnType<Runtime["entityReads"]["getEntityTypeConfig"]>["dates"]
>;

/** Every type that declares dates, whichever package it comes from. */
function declaredDates({
  entityReads,
}: Pick<Runtime, "entityReads">): [string, TypeDates][] {
  return entityReads.getEntityTypes().flatMap((type) => {
    const { dates } = entityReads.getEntityTypeConfig(type);
    return dates ? [[type, dates] satisfies [string, TypeDates]] : [];
  });
}

/** The types whose dates a calendar shows. */
export function datedTypes(runtime: Pick<Runtime, "entityReads">): string[] {
  return declaredDates(runtime).map(([type]) => type);
}

/** How the days of a window begin: its months, or its years when it is long. */
function beginnings({ first, last }: Days): string[] {
  const [year = 0, month = 1] = first.split("-").map(Number);
  const [toYear = 0, toMonth = 1] = last.split("-").map(Number);
  const months = (toYear - year) * 12 + toMonth - month + 1;
  return months > MONTHS_APART
    ? Array.from({ length: toYear - year + 1 }, (_, index) => `${year + index}`)
    : Array.from({ length: months }, (_, index) =>
        utcDay(new Date(Date.UTC(year, month - 1 + index, 1))).slice(0, 7),
      );
}

/** Which records one reader reaches; spread into a read. */
export interface Reach {
  readonly visibilityScope: ReturnType<typeof permissionToVisibilityScope>;
  readonly keptTargets?: readonly EntitySharingTarget[];
}

/** What a caller's level alone reads: all there is where others read along. */
export function levelReach(caller: OperatorCaller | null): Reach {
  return { visibilityScope: permissionToVisibilityScope(caller?.permission) };
}

/**
 * What a person reaches on their own page: what their level reads, and what
 * their groups were given. Never for a tool's answer, which others may read.
 * Ask once per request; they may leave a group at any time.
 */
export async function pageReach(
  runtime: Pick<Runtime, "auth" | "groupRecords">,
  caller: OperatorCaller | null,
): Promise<Reach> {
  const level = levelReach(caller);
  if (!caller || caller.conversation) return level;
  const person = (await runtime.auth()?.listUsers())?.find(
    ({ userId }) => userId === caller.actor.id,
  );
  const kept = person ? await runtime.groupRecords().keptTargets(person) : [];
  return { ...level, ...(kept.length > 0 && { keptTargets: kept }) };
}

/** Sooner first; on one day by what the date is, then by name. */
function inOrder(a: DatedEntry, b: DatedEntry): number {
  return (
    a.day.localeCompare(b.day) ||
    a.label.localeCompare(b.label) ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id)
  );
}

/** The dates a record holds that count now and fall on these days. */
export function datesOf(
  runtime: Pick<Runtime, "entityReads" | "entityShapes">,
  entity: BaseEntity,
  { first, last }: Days,
  today: string,
): DatedEntry[] {
  const { entityType, id } = entity;
  const metadata: Readonly<Record<string, unknown>> = entity.metadata;
  const status = z.string().safeParse(metadata["status"]).data;
  return (
    runtime.entityReads.getEntityTypeConfig(entityType).dates ?? []
  ).flatMap(({ field, label, statuses }) => {
    // A record kept by hand may hold words where a day belongs.
    const day = z.iso.date().safeParse(metadata[field]).data;
    if (day === undefined || day < first || day > last) return [];
    if (statuses && !statuses.includes(status ?? "")) return [];
    return [
      {
        entityType,
        id,
        title: (runtime.entityShapes.displayTitle(entity) ?? id).slice(0, 200),
        label,
        field,
        day,
        ...(status === undefined ? {} : { status }),
        overdue: day < today,
      },
    ];
  });
}

/** Many records' dates, each once, sooner first. */
export function datesOfAll(
  runtime: Pick<Runtime, "entityReads" | "entityShapes">,
  entities: readonly BaseEntity[],
  days: Days,
  today: string,
): DatedEntry[] {
  const unique = new Map(
    entities
      .flatMap((entity) => datesOf(runtime, entity, days, today))
      .map((entry) => [
        `${entry.entityType}:${entry.id}:${entry.field}`,
        entry,
      ]),
  );
  return [...unique.values()].sort(inOrder);
}

/**
 * The dates other entries hold within some days, as a reader may see them.
 * A type names its own dates, so the calendar shows those of a package it has
 * never heard of. They stay dates: none becomes an event, here or in a feed.
 */
export async function datedEntries(
  runtime: Pick<Runtime, "entityReads" | "entityShapes">,
  { keptTargets = [], ...level }: Reach,
  days: Days,
  today: string,
): Promise<{ entries: DatedEntry[]; more: boolean }> {
  const reads = await Promise.all(
    declaredDates(runtime).flatMap(([entityType, dates]) => {
      const kept = keptTargets.filter(
        (target) => target.entityType === entityType,
      );
      return dates.flatMap(({ field }) =>
        beginnings(days).map((prefix) =>
          runtime.entityReads.listEntities({
            entityType,
            options: {
              filter: {
                ...level,
                ...(kept.length > 0 && { keptTargets: kept }),
                metadataPrefix: { [field]: prefix },
              },
              limit: READ_LIMIT,
            },
          }),
        ),
      );
    }),
  );
  return {
    entries: datesOfAll(runtime, reads.flat(), days, today),
    more: reads.some((read) => read.length === READ_LIMIT),
  };
}
