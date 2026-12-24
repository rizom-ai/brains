import type { EntitySummary, StudioApi } from "./api";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import { studioGroupingQuerySchema } from "../../src/grouping-query";

export function overturned(row: EntitySummary): boolean {
  return (
    (row.entityType === "decision" || row.entityType === "insight") &&
    row.frontmatter["status"] === "superseded"
  );
}

/** Match the agenda's In and Drafting lanes. Dated opportunities come first. */
export function projectNextStep(
  brief: EntitySummary,
  rows: readonly EntitySummary[],
): string {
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
  const step = first?.frontmatter["nextStep"];
  const fallback = brief.frontmatter["nextStep"];
  return (
    (typeof step === "string" && step.trim()) ||
    (typeof fallback === "string" ? fallback.trim() : "")
  );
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
): Promise<EntitySummary[]> {
  const rows = await allPages(signal, (offset) =>
    api.fetchEntities(
      "project",
      studioCollectionQuerySchema.parse({
        scope: "collection",
        offset,
        limit: 100,
      }),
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

export type Progress = Record<
  "take" | "todo" | "doing" | "done",
  EntitySummary[]
>;
export function projectProgress(rows: EntitySummary[]): Progress {
  const progress: Progress = { take: [], todo: [], doing: [], done: [] };
  for (const row of rows) {
    if (row.entityType !== "action-item") continue;
    const { status, assignedTo } = row.frontmatter;
    if (status === "open")
      (Array.isArray(assignedTo) && assignedTo.length
        ? progress.todo
        : progress.take
      ).push(row);
    else if (status === "doing" || status === "blocked")
      progress.doing.push(row);
    else if (status === "done") progress.done.push(row);
  }
  return progress;
}
