import { z } from "@brains/utils/zod";
export interface Fact {
  id: string;
  entityType: string;
  updated: string;
  frontmatter: Record<string, unknown>;
}
const day = 86400000;
export interface Finding {
  id: string;
  reason:
    | "waiting"
    | "released"
    | "follow"
    | "resolved"
    | "late"
    | "tight"
    | "stalled"
    | "blocked"
    | "progress"
    | "decision"
    | "milestone"
    | "review"
    | "idle";
}
const signalSchema: z.ZodType<Finding> = z.object({
  id: z.string(),
  reason: z.enum([
    "waiting",
    "released",
    "follow",
    "resolved",
    "late",
    "tight",
    "stalled",
    "blocked",
    "progress",
    "decision",
    "milestone",
    "review",
    "idle",
  ]),
});
const editionSchema: z.ZodType<{ at: number; items: Finding[] }> = z.object({
  at: z.number(),
  items: z.array(signalSchema),
});
export interface Schedule {
  id: string;
  expires: number;
  daily: number;
  weekly: number;
  last: number;
  failed: boolean;
}
export interface Monitor extends Schedule {
  project: string;
  next: number;
  current: Finding[];
  morning?: z.infer<typeof editionSchema> | undefined;
  week?: z.infer<typeof editionSchema> | undefined;
}
const scheduleFields = {
  id: z.uuid(),
  expires: z.number(),
  daily: z.number(),
  weekly: z.number(),
  last: z.number(),
  failed: z.boolean(),
};
export const scheduleSchema: z.ZodType<Schedule> = z.object(scheduleFields);
export const monitorSchema: z.ZodType<Monitor> = z.object({
  ...scheduleFields,
  project: z.string(),
  next: z.number(),
  current: z.array(signalSchema),
  morning: editionSchema.optional(),
  week: editionSchema.optional(),
});

export function advanceSchedule(
  next: number,
  now: number,
  days: number,
): { next: number; publish: boolean } {
  const period = days * day;
  if (now < next) return { next, publish: false };
  const elapsed = now - next;
  return {
    next: next + (Math.floor(elapsed / period) + 1) * period,
    publish: elapsed % period < 900000,
  };
}
function mine(value: unknown, owner: string): boolean {
  if (!Array.isArray(value) || value.length !== 1) return false;
  const person: unknown = value[0];
  return (
    (typeof person === "object" && person && "id" in person
      ? person.id
      : person) === `user:${owner}`
  );
}
export function evaluateProject(
  rows: Fact[],
  owner: string,
  now: number,
  previous: Finding[],
): Finding[] {
  const cards = new Map(
    rows
      .filter((r) => r.entityType === "action-item")
      .map((r) => [r.id, r.frontmatter["status"]]),
  );
  const items: Finding[] = [];
  const today = Date.parse(new Date(now).toISOString().slice(0, 10));
  for (const { id, entityType, updated, frontmatter: f } of rows) {
    const add = (reason: Finding["reason"]): void => {
      items.push({ id, reason });
    };
    const ago = now - Date.parse(updated);
    const status = f["status"];
    const due = Date.parse(String(f["dueDate"])) - today;
    if (
      entityType === "project" &&
      f["phase"] === "active" &&
      rows.every((r) => now - Date.parse(r.updated) >= 14 * day)
    )
      add("idle");
    if (
      entityType === "milestone" &&
      ["active", "planned"].includes(String(status)) &&
      Date.parse(String(f["target"])) - today <= 7 * day
    )
      add("milestone");
    if (entityType === "assignment" && status === "in-review") add("review");
    if (entityType === "decision" && status === "active" && ago <= 7 * day)
      add("decision");
    if (entityType !== "action-item") continue;
    const had = (reason: Finding["reason"]): boolean =>
      previous.some((s) => s.id === id && s.reason === reason);
    if (status === "done") {
      if (had("follow")) add("resolved");
      if (ago <= 7 * day) add("progress");
      continue;
    }
    if (!["doing", "open", "blocked"].includes(String(status))) continue;
    const deps = Array.isArray(f["dependsOn"]) ? f["dependsOn"] : [];
    const waiting = deps.some((k) => cards.get(k) !== "done");
    if (waiting) add("waiting");
    else if (deps.length && had("waiting") && status !== "blocked")
      add("released");
    if (status === "blocked") add("blocked");
    if (ago >= 14 * day) add("stalled");
    if (due < 0) add("late");
    else if (
      due <= 7 * day &&
      (waiting || status === "blocked" || ago >= 7 * day)
    )
      add("tight");
    if (
      f["commitment"] === true &&
      mine(f["assignedTo"], owner) &&
      (waiting || status === "blocked" || due <= 2 * day || ago >= 7 * day)
    )
      add("follow");
  }
  return items;
}
export function visibleReport(
  state: Monitor,
  rows: Fact[],
  owner: string,
  now: number,
): Monitor {
  const live = evaluateProject(rows, owner, now, []);
  const keep = ({ id, reason }: Finding): boolean => {
    if (reason === "resolved" || reason === "released") {
      const f = rows.find(
        (r) => r.entityType === "action-item" && r.id === id,
      )?.frontmatter;
      if (reason === "resolved")
        return f?.["status"] === "done" && mine(f["assignedTo"], owner);
      return (
        !!f &&
        ["open", "doing"].includes(String(f["status"])) &&
        Array.isArray(f["dependsOn"]) &&
        f["dependsOn"].length > 0 &&
        !live.some((s) => s.id === id && s.reason === "waiting")
      );
    }
    return live.some((s) => s.id === id && s.reason === reason);
  };
  const filter = (edition: Monitor["week"]): Monitor["week"] =>
    edition && { ...edition, items: edition.items.filter(keep) };
  return {
    ...state,
    current: state.current.filter(keep),
    morning: filter(state.morning),
    week: filter(state.week),
  };
}
export function checkProject(
  state: Monitor,
  rows: Fact[],
  owner: string,
  now: number,
): Monitor {
  const current = evaluateProject(rows, owner, now, state.current);
  const daily = advanceSchedule(state.daily, now, 1),
    weekly = advanceSchedule(state.weekly, now, 7);
  const next = {
    ...state,
    current,
    failed: false,
    last: now,
    next: Math.min(now + 900000, daily.next, weekly.next),
    daily: daily.next,
    weekly: weekly.next,
  };
  if (daily.publish)
    next.morning = {
      at: now,
      items: current.filter(
        (s) => !["progress", "decision"].includes(s.reason),
      ),
    };
  if (weekly.publish)
    next.week = {
      at: now,
      items: current.filter((s) => s.reason !== "follow"),
    };
  return next;
}
