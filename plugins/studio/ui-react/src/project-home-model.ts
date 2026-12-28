import { isRecord } from "@brains/utils/is-record";
import type { EntitySummary, StudioApi } from "./api";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import { studioGroupingQuerySchema } from "../../src/grouping-query";

/** A field of an entry, where it holds words. */
export function text(row: EntitySummary, key: string): string {
  const value = row.frontmatter[key];
  return typeof value === "string" ? value : "";
}

export function overturned(row: EntitySummary): boolean {
  return (
    (row.entityType === "decision" || row.entityType === "insight") &&
    row.frontmatter["status"] === "superseded"
  );
}

function stated(row: EntitySummary | undefined): string {
  const step = row?.frontmatter["nextStep"];
  return typeof step === "string" ? step.trim() : "";
}

export interface ProjectNextStep {
  step: string;
  /** The opportunity it is borrowed from; none for the project's own. */
  from?: EntitySummary;
}

/**
 * The project's own next step, the same for everyone. Without one, the step of
 * the nearest opportunity in the agenda's In and Drafting lanes, dated ones
 * first, named as its source: not everyone who reads the project reads that.
 */
export function projectNextStep(
  brief: EntitySummary,
  rows: readonly EntitySummary[],
): ProjectNextStep | undefined {
  const own = stated(brief);
  if (own) return { step: own };
  let first: EntitySummary | undefined;
  let earliest = "";
  for (const candidate of rows) {
    const { status, deadline } = candidate.frontmatter;
    if (
      candidate.entityType !== "opportunity" ||
      (status !== "in" && status !== "drafting")
    )
      continue;
    const date = typeof deadline === "string" && deadline ? deadline : "~";
    if (
      !first ||
      date < earliest ||
      (date === earliest && candidate.id < first.id)
    ) {
      first = candidate;
      earliest = date;
    }
  }
  const step = stated(first);
  return first && step ? { step, from: first } : undefined;
}

/** Read the caller's admitted pages. Never show a partial count as the total. */
async function allPages(
  signal: AbortSignal,
  load: (
    offset: number,
  ) => Promise<{ entities: EntitySummary[]; total: number }>,
): Promise<EntitySummary[]> {
  const rows: EntitySummary[] = [];
  const seen = new Set<string>();
  let total: number | undefined;
  do {
    signal.throwIfAborted();
    const page = await load(rows.length);
    total ??= page.total;
    if (
      total !== page.total ||
      rows.length + page.entities.length > total ||
      (!page.entities.length && rows.length < total)
    )
      throw new Error("Projects changed during loading.");
    for (const row of page.entities) {
      const key = JSON.stringify([row.entityType, row.id]);
      if (seen.has(key))
        throw new Error("Project membership changed during loading.");
      seen.add(key);
      rows.push(row);
    }
  } while (rows.length < total);
  return rows;
}

export async function readBriefs(
  api: Pick<StudioApi, "fetchEntities">,
  key: string,
  signal: AbortSignal,
  principal?: string,
): Promise<EntitySummary[]> {
  const rows = await allPages(signal, (offset) =>
    api.fetchEntities(
      "project",
      studioCollectionQuerySchema.parse({
        scope: "collection",
        offset,
        limit: 100,
      }),
      principal ? { principal, signal } : undefined,
    ),
  );
  return rows.filter(
    ({ frontmatter: f }) =>
      f["grouping"] === key &&
      f["phase"] !== "archived" &&
      typeof f["value"] === "string" &&
      f["value"].trim().length > 0,
  );
}

export async function readProjectMembers(
  api: Pick<StudioApi, "fetchGrouping">,
  brief: EntitySummary,
  signal: AbortSignal,
): Promise<EntitySummary[]> {
  const { grouping, value } = brief.frontmatter;
  if (typeof grouping !== "string" || typeof value !== "string")
    throw new Error("Missing project binding");
  return allPages(signal, async (offset) => {
    const page = await api.fetchGrouping(
      grouping,
      studioGroupingQuerySchema.parse({ value, offset, limit: 100 }),
      signal,
    );
    if (page.kind !== "members") throw new Error("Missing project members");
    return page;
  });
}

/** Who a field names: a person by their key, or by name without an account. */
export function peopleOf(row: EntitySummary, field: string): string[] {
  const values = row.frontmatter[field];
  if (!Array.isArray(values)) return [];
  return values.flatMap((value: unknown) => {
    const id = isRecord(value) ? (value["id"] ?? value["name"]) : value;
    return typeof id === "string" && id ? [id] : [];
  });
}

export type Progress = Record<
  "take" | "todo" | "doing" | "blocked" | "done",
  EntitySummary[]
>;
export function projectProgress(rows: EntitySummary[]): Progress {
  const progress: Progress = {
    take: [],
    todo: [],
    doing: [],
    blocked: [],
    done: [],
  };
  for (const row of rows) {
    if (row.entityType !== "action-item") continue;
    const { status } = row.frontmatter;
    if (status === "open") {
      progress.todo.push(row);
      if (!peopleOf(row, "assignedTo").length) progress.take.push(row);
    } else if (status === "doing" || status === "blocked")
      progress[status].push(row);
    else if (status === "done") progress.done.push(row);
  }
  return progress;
}

/** Coordination keeps the source order of ongoing work, regardless of status. */
export function activeCards(
  rows: EntitySummary[],
  progress: Progress,
): EntitySummary[] {
  const { take, todo, doing, blocked } = progress;
  const unclaimed = new Set(take),
    ongoing = new Set([...doing, ...blocked]);
  return [
    ...take,
    ...todo.filter((card) => !unclaimed.has(card)),
    ...rows.filter((card) => ongoing.has(card)),
  ];
}

/** A step that changes who carries a project, as the server names it. */
export type CarrierStep =
  "ask" | "withdraw" | "release" | "assign" | "approve" | "decline";

/** Who carries a project or asked to, and the steps open to the viewer. */
export type CarrierView =
  | { state: "carried"; by: string; steps: CarrierStep[] }
  | { state: "asked"; by: string; steps: CarrierStep[] }
  | { state: "free"; steps: CarrierStep[] };

function firstMember(brief: EntitySummary, field: string): string | undefined {
  const values = brief.frontmatter[field];
  const first: unknown = Array.isArray(values) ? values[0] : undefined;
  return typeof first === "string" && first ? first : undefined;
}

/**
 * A team member asks to carry and an admin decides; the server holds the
 * same rules. `member` is the viewer's key when they are on the roster.
 */
export function carrierView(
  brief: EntitySummary,
  viewer: { member?: string | undefined; admin: boolean; canAct: boolean },
): CarrierView {
  const { member, admin } = viewer;
  const able = viewer.canAct && !!member;
  const carrier = firstMember(brief, "carrier");
  if (carrier)
    return {
      state: "carried",
      by: carrier,
      steps: !able
        ? []
        : admin
          ? ["release", "assign"]
          : carrier === member
            ? ["release"]
            : [],
    };
  const asked = firstMember(brief, "carrierRequest");
  if (asked)
    return {
      state: "asked",
      by: asked,
      steps: !able
        ? []
        : admin
          ? ["approve", "decline"]
          : asked === member
            ? ["withdraw"]
            : [],
    };
  return { state: "free", steps: !able ? [] : admin ? ["assign"] : ["ask"] };
}
