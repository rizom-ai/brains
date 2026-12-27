import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  permissionToVisibilityScope,
  type ContentVisibility,
  type ServiceGroupingReads,
} from "@brains/sdk/internal/service-runtime";
import type { OperatorCaller } from "@brains/sdk/services";
import type { AgendaContext } from "./agenda-context";
import type { AgendaData, AgendaRow, Focus } from "./agenda-schemas";

/** A record as the page shows it: in a row, or open. */
type Shown = Pick<AgendaRow | Focus, "id" | "status" | "projects" | "canStart">;

/** An inconsistent page is not a zero count. */
export async function availableCards(
  reads: Pick<ServiceGroupingReads, "queryGroupingMembers">,
  grouping: string,
  value: string,
  visibilityScope: ContentVisibility,
): Promise<number | undefined> {
  const seen = new Set<string>();
  let total: number | undefined;
  let count = 0;
  do {
    const page = await reads.queryGroupingMembers({
      grouping,
      value,
      visibilityScope,
      entityTypes: ["action-item"],
      limit: 100,
      offset: seen.size,
      sort: "updated-desc",
    });
    total ??= page.total;
    if (total !== page.total || (!page.entities.length && seen.size < total))
      return undefined;
    for (const { id, metadata } of page.entities) {
      if (seen.has(id)) return undefined;
      seen.add(id);
      const owners = metadata["assignedTo"];
      if (
        metadata["status"] === "open" &&
        (owners === undefined || (Array.isArray(owners) && !owners.length))
      )
        count++;
    }
  } while (seen.size < total);
  return seen.size === total ? count : undefined;
}

/** Resolve just the displayed records. No membership or brief is inferred from a title. */
export async function withAgendaProjects(
  context: AgendaContext,
  caller: OperatorCaller | null,
  data: AgendaData,
): Promise<AgendaData> {
  const runtime = context.projects;
  if (
    !runtime ||
    caller?.permission !== "admin" ||
    !context.entityService.getEntityTypes().includes("project")
  )
    return data;
  const { board } = runtime;
  const key = await runtime.key();
  const reads = runtime.groupingReads;
  await reads.ensureGroupingsCurrent();
  const group = reads
    .getGroupings()
    .find((item) => item.key === key && item.types.includes("opportunity"));
  if (!group) return data;
  const visibilityScope = permissionToVisibilityScope(caller.permission);
  const cache = new Map<
    string,
    NonNullable<AgendaRow["projects"]>[number] | null
  >();
  const { open, triage } = data;
  const rows: Shown[] = [
    ...(data.shown?.rows ?? [
      ...data.actNow.rows,
      ...data.next.rows,
      ...data.decide.rows,
      ...data.waiting.rows,
    ]),
    ...(open?.state === "record" ? [open.record] : []),
    ...(triage?.state === "record" ? [triage.record] : []),
  ];
  const byId = new Map<string, Shown[]>();
  for (const row of rows) byId.set(row.id, [...(byId.get(row.id) ?? []), row]);
  for (const [id, items] of byId) {
    const source = await context.entityService.getEntity({
      entityType: "opportunity",
      id,
      visibilityScope,
      source: true,
    });
    if (!source) continue;
    const values: unknown =
      parseMarkdown(source.content).frontmatter[group.field] ?? [];
    if (!Array.isArray(values)) continue;
    const projects: NonNullable<AgendaRow["projects"]> = [];
    for (const value of new Set<unknown>(values)) {
      if (
        typeof value !== "string" ||
        !value.trim() ||
        value.length > 160 ||
        (group.values && !group.values.includes(value))
      )
        continue;
      if (!cache.has(value)) {
        const [brief] = await context.entityService.listEntities({
          entityType: "project",
          options: {
            filter: {
              visibilityScope,
              metadata: { grouping: group.key, value },
            },
            limit: 1,
          },
        });
        const title = brief?.metadata["title"];
        if (
          !brief ||
          brief.metadata["phase"] === "archived" ||
          typeof title !== "string"
        ) {
          cache.set(value, null);
          continue;
        }
        const count =
          board && group.types.includes("action-item")
            ? await availableCards(reads, group.key, value, visibilityScope)
            : undefined;
        cache.set(value, { value, title, count });
      }
      const project = cache.get(value);
      if (project) projects.push(project);
    }
    for (const row of items) {
      if (projects.length) row.projects = projects;
      if (!values.length && row.status === "watch") row.canStart = true;
    }
  }
  return data;
}
