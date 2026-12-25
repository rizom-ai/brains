import type { EntitySummary as Row } from "./api";
import { projectProgress } from "./project-home-model";
export interface WorkProject {
  brief: Row;
  rows: Row[];
}
export function ids(values: unknown): string[] {
  return Array.isArray(values)
    ? values.filter((v: unknown): v is string => typeof v === "string" && !!v)
    : [];
}
function active(rows: Row[]): Row[] {
  const p = projectProgress(rows);
  return [...p.take, ...p.todo, ...p.doing];
}
export interface Cycle {
  follow: Row[];
  waiting: Map<string, (Row | undefined)[]>;
  ready: Row[];
  timeline: { item: Row; cards: Row[] }[];
  open: Row[];
}
export function workCycle(rows: Row[], owner: string, today: string): Cycle {
  const all = rows.filter((r) => r.entityType === "action-item");
  const index = new Map(all.map((c) => [c.id, c]));
  const waiting = new Map<string, (Row | undefined)[]>();
  const ready: Row[] = [],
    follow: Row[] = [];
  const open = active(rows);
  const day = 86400000,
    now = Date.parse(today);
  const groups = new Map<string, Row[]>();
  for (const card of all) {
    const key = card.frontmatter["milestone"];
    if (typeof key === "string" && card.frontmatter["status"] !== "dropped") {
      const group = groups.get(key) ?? [];
      group.push(card);
      groups.set(key, group);
    }
  }
  for (const card of open) {
    const { commitment, assignedTo, dueDate, status, dependsOn } =
      card.frontmatter;
    const pending = ids(dependsOn)
      .map((id) => index.get(id))
      .filter((c) => c?.frontmatter["status"] !== "done");
    if (pending.length) waiting.set(card.id, pending);
    else if (status !== "blocked") ready.push(card);
    if (
      commitment === true &&
      owner &&
      ids(assignedTo).includes(`user:${owner}`) &&
      (status === "blocked" ||
        pending.length ||
        (typeof dueDate === "string" && Date.parse(dueDate) <= now + 2 * day) ||
        now - Date.parse(card.updated) >= 7 * day)
    )
      follow.push(card);
  }
  const timeline = rows
    .filter((r) => r.entityType === "milestone")
    .map((item) => ({ item, cards: groups.get(item.id) ?? [] }))
    .sort(
      (a, b) =>
        String(a.item.frontmatter["target"]).localeCompare(
          String(b.item.frontmatter["target"]),
        ) || a.item.id.localeCompare(b.item.id),
    );
  return { follow, waiting, ready, timeline, open };
}
export function acrossProjects(projects: WorkProject[]): {
  shared: { card: Row; projects: Row[] }[];
  owners: Map<string, Set<string>>;
  open: number;
} {
  const cards = new Map<string, { card: Row; projects: Row[] }>(),
    owners = new Map<string, Set<string>>();
  for (const { brief, rows } of projects) {
    for (const card of active(rows)) {
      const entry = cards.get(card.id) ?? { card, projects: [] };
      entry.projects.push(brief);
      cards.set(card.id, entry);
      for (const id of ids(card.frontmatter["assignedTo"])) {
        const set = owners.get(id) ?? new Set<string>();
        set.add(brief.id);
        owners.set(id, set);
      }
    }
  }
  return {
    shared: [...cards.values()].filter((x) => x.projects.length > 1),
    owners,
    open: cards.size,
  };
}
