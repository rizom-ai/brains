import { isRecord } from "@brains/utils/is-record";
import type { z } from "@brains/utils/zod";
import { validationIssues } from "./operator-view-diagnostics";
import type { RuntimeOperatorParseResult } from "./operator-view-runtime-types";

/*
 * A view shows what people and other systems wrote, so a row in it may be
 * longer, or there may be more of them, than the page has room for. That is
 * no fault of the view, and never closes the page:
 *
 *   text over its limit           cut, ending in "…"
 *   a list of words over it       cut, ending in "+3 more"
 *   a list of rows over it        cut, with a notice beside it that says so
 *
 * Nothing is left out without a word. A view wrong in any other way, or a list
 * with nowhere to say what it leaves out, is refused as before.
 */

type Path = readonly PropertyKey[];

/** A value over its limit, and how much of it there is room for. */
interface Excess {
  readonly path: Path;
  readonly room: number;
}

/** What a list leaves out, and where among the view's blocks to say it. */
interface Omission {
  readonly blocks: Path;
  readonly index: number;
  readonly text: string;
}

interface Fit {
  readonly input: unknown;
  readonly shortened: readonly Path[];
  readonly omissions: readonly Omission[];
}

/** The keys under which a view, tab, card, or region keeps its blocks. */
const BLOCK_LISTS: ReadonlySet<PropertyKey> = new Set([
  "blocks",
  "primary",
  "aside",
]);

function listOf(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function valueAt(value: unknown, path: Path): unknown {
  return path.reduce<unknown>(
    (holder, key) =>
      typeof holder === "object" && holder !== null
        ? Reflect.get(holder, key)
        : undefined,
    value,
  );
}

function replaceAt(
  value: unknown,
  path: Path,
  replace: (value: unknown) => unknown,
): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return replace(value);
  if (Array.isArray(value)) {
    return listOf(value).map((item, index) =>
      index === key ? replaceAt(item, rest, replace) : item,
    );
  }
  return isRecord(value)
    ? { ...value, [key]: replaceAt(Reflect.get(value, key), rest, replace) }
    : value;
}

/** The outermost first: what a cut list no longer holds needs no cut itself. */
function excesses(error: z.ZodError): readonly Excess[] {
  return error.issues
    .flatMap((issue) =>
      issue.code === "too_big" &&
      (issue.origin === "string" || issue.origin === "array")
        ? [{ path: issue.path, room: Number(issue.maximum) }]
        : [],
    )
    .sort((left, right) => left.path.length - right.path.length);
}

function shortText(value: string, room: number): string {
  const text = value.trim();
  if (text.length <= room) return text;
  // Half of a surrogate pair is no character.
  const kept = text.slice(0, room - 1).replace(/[\uD800-\uDBFF]$/, "");
  return `${kept.trimEnd()}…`;
}

/** The nearest name above a list: its own block's, its row's, or its page's. */
function nameAbove(input: unknown, path: Path): string | undefined {
  if (path.length === 0) return undefined;
  const above = path.slice(0, -1);
  const holder = valueAt(input, above);
  const name = isRecord(holder)
    ? [holder["label"], holder["title"]].find(
        (value): value is string =>
          typeof value === "string" && value.trim() !== "",
      )
    : undefined;
  return name ? shortText(name, 160) : nameAbove(input, above);
}

/** Before the block that holds the list, or first in what holds blocks. */
function placeBeside(
  input: unknown,
  path: Path,
): Pick<Omission, "blocks" | "index"> | undefined {
  const key = path.at(-1);
  if (key === undefined) return undefined;
  const above = path.slice(0, -1);
  const list = above.at(-1);
  if (typeof key === "number" && list !== undefined && BLOCK_LISTS.has(list)) {
    return { blocks: above, index: key };
  }
  const holder = valueAt(input, above);
  return isRecord(holder) && Array.isArray(holder["blocks"])
    ? { blocks: [...above, "blocks"], index: 0 }
    : placeBeside(input, above);
}

function idIn(known: ReadonlySet<unknown>): (id: unknown) => boolean {
  return (id) => known.has(typeof id === "string" ? id.trim() : id);
}

/** A map without some of its points names none of them elsewhere either. */
function withoutLostPoints(block: unknown): unknown {
  if (!isRecord(block) || block["type"] !== "spatial") return block;
  const points = listOf(block["points"]).filter(isRecord);
  const zones = listOf(block["zones"]).filter(isRecord);
  const idsOf = (items: readonly Record<string, unknown>[]): unknown[] =>
    items.map(({ id }) => (typeof id === "string" ? id.trim() : id));
  const isPoint = idIn(new Set(idsOf(points)));
  const isZone = idIn(new Set(idsOf(zones)));
  const membersOf = (group: Record<string, unknown>): unknown[] =>
    listOf(group["memberIds"]).filter(isPoint);
  return {
    ...block,
    points: points.map(({ relatedIds, zoneId, ...point }) => ({
      ...point,
      ...(relatedIds !== undefined && {
        relatedIds: listOf(relatedIds).filter(isPoint),
      }),
      ...(zoneId !== undefined && isZone(zoneId) && { zoneId }),
    })),
    ...(block["zones"] !== undefined && {
      zones: zones.map((zone) => ({ ...zone, memberIds: membersOf(zone) })),
    }),
    ...(block["clusters"] !== undefined && {
      clusters: listOf(block["clusters"])
        .filter(isRecord)
        .map((cluster) => ({ ...cluster, memberIds: membersOf(cluster) }))
        .filter((cluster) => cluster.memberIds.length > 1),
    }),
    ...(block["relationships"] !== undefined && {
      relationships: listOf(block["relationships"])
        .filter(isRecord)
        .filter(({ sourceId, targetId }) =>
          [sourceId, targetId].every((id) => isPoint(id) || isZone(id)),
        ),
    }),
  };
}

function cutRows(
  fit: Fit,
  { path, room }: Excess,
  rows: readonly unknown[],
): Fit {
  const key = path.at(-1);
  const holdsBlocks = key !== undefined && BLOCK_LISTS.has(key);
  // A list of blocks says it in a block of its own, which takes a place.
  const kept = holdsBlocks ? room - 1 : room;
  const place = holdsBlocks
    ? { blocks: path, index: kept }
    : placeBeside(fit.input, path);
  if (!place) return fit;
  const name = nameAbove(fit.input, path);
  const first = `first ${kept} of ${rows.length} are shown here.`;
  return {
    input: replaceAt(
      replaceAt(fit.input, path, () => rows.slice(0, kept)),
      path.slice(0, -1),
      withoutLostPoints,
    ),
    shortened: [...fit.shortened, path],
    omissions: [
      ...fit.omissions,
      { ...place, text: name ? `${name}: the ${first}` : `The ${first}` },
    ],
  };
}

function cut(fit: Fit, excess: Excess): Fit {
  const { path, room } = excess;
  const value = valueAt(fit.input, path);
  const shortenedTo = (short: unknown): Fit => ({
    ...fit,
    input: replaceAt(fit.input, path, () => short),
    shortened: [...fit.shortened, path],
  });
  if (typeof value === "string") {
    return value.length > room ? shortenedTo(shortText(value, room)) : fit;
  }
  const rows = listOf(value);
  if (rows.length <= room) return fit;
  return rows.every((row) => typeof row === "string")
    ? shortenedTo([
        ...rows.slice(0, room - 1),
        `+${rows.length - room + 1} more`,
      ])
    : cutRows(fit, excess, rows);
}

/** One notice for each list of blocks, before the first block it is about. */
function withOmissionsSaid(fit: Fit): Fit {
  const lists = new Map(
    fit.omissions.map(({ blocks }) => [JSON.stringify(blocks), blocks]),
  );
  return {
    ...fit,
    omissions: [],
    // The innermost first: a notice moves the blocks after it along.
    input: [...lists]
      .sort(([, left], [, right]) => right.length - left.length)
      .reduce((input, [key, list]) => {
        const said = fit.omissions.filter(
          ({ blocks }) => JSON.stringify(blocks) === key,
        );
        const index = Math.min(...said.map((omission) => omission.index));
        const notice = {
          type: "notice",
          text: [...new Set(said.map(({ text }) => text))].join("\n"),
        };
        return replaceAt(input, list, (value) => {
          const blocks = listOf(value);
          return [...blocks.slice(0, index), notice, ...blocks.slice(index)];
        });
      }, fit.input),
  };
}

function parseFit<T>(
  schema: z.ZodType<T>,
  fit: Fit,
): RuntimeOperatorParseResult<T> {
  const result = schema.safeParse(fit.input);
  if (result.success) {
    return fit.omissions.length > 0
      ? parseFit(schema, withOmissionsSaid(fit))
      : {
          success: true,
          data: result.data,
          ...(fit.shortened.length > 0 && { shortened: fit.shortened }),
        };
  }
  const next = excesses(result.error).reduce(cut, fit);
  return next === fit
    ? { success: false, issues: validationIssues(result.error) }
    : parseFit(schema, next);
}

/** Parses a view, shortened where it holds more than the page has room for. */
export function parseFitted<T>(
  schema: z.ZodType<T>,
  input: unknown,
): RuntimeOperatorParseResult<T> {
  return parseFit(schema, { input, shortened: [], omissions: [] });
}
