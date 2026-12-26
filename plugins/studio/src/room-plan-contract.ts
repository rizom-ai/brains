import { z } from "@brains/utils/zod";
import { monitorSchema, scheduleSchema, type Monitor } from "./project-monitor";
const revision = z.number().int().nonnegative();
const roomId = z.string().min(1).max(500);
export type PlanAction =
  | { kind: "read" }
  | {
      kind: "monitor";
      revision: number;
      project: string;
      first: number;
      weekly: number;
    }
  | { kind: "report"; id: string }
  | { kind: "unmonitor"; revision: number; id: string }
  | { kind: "visit"; revision: number; through: number }
  | { kind: "profile"; revision: number; text: string }
  | { kind: "watch"; revision: number; roomId: string; topic: string }
  | {
      kind: "schedule";
      revision: number;
      roomId: string;
      topic: string;
      first: number;
      cadence: "daily" | "weekly";
    }
  | { kind: "stop"; revision: number; id: string };
export const planAction: z.ZodType<PlanAction> = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("read") }),
  z.strictObject({
    kind: z.literal("monitor"),
    revision,
    project: z.string().min(1).max(160),
    first: z.number().int().positive(),
    weekly: z.number().int().positive(),
  }),
  z.strictObject({ kind: z.literal("report"), id: z.uuid() }),
  z.strictObject({ kind: z.literal("unmonitor"), revision, id: z.uuid() }),
  z.strictObject({
    kind: z.literal("visit"),
    revision,
    through: z.number().int().positive(),
  }),
  z.strictObject({
    kind: z.literal("profile"),
    revision,
    text: z.string().trim().max(600),
  }),
  z.strictObject({
    kind: z.literal("watch"),
    revision,
    roomId,
    topic: z.string().trim().min(1).max(120),
  }),
  z.strictObject({
    kind: z.literal("schedule"),
    revision,
    roomId,
    topic: z.string().trim().min(1).max(1200),
    first: z.number().int().positive(),
    cadence: z.enum(["daily", "weekly"]),
  }),
  z.strictObject({ kind: z.literal("stop"), revision, id: z.uuid() }),
]);
export interface Rule {
  id: string;
  roomId: string;
  topic: string;
  next: number;
  remaining: number;
  cadence?: "daily" | "weekly" | undefined;
  status:
    | "scheduled"
    | "checking"
    | "matched"
    | "failed"
    | "quiet"
    | "started"
    | "busy";
  match?: string | undefined;
  /** Whether more was said between two checks than it could look at. */
  skipped?: boolean | undefined;
}
export const ruleSchema: z.ZodType<Rule> = z.object({
  id: z.uuid(),
  roomId,
  topic: z.string(),
  next: z.number(),
  remaining: z.number().int().nonnegative(),
  cadence: z.enum(["daily", "weekly"]).optional(),
  status: z.enum([
    "scheduled",
    "checking",
    "matched",
    "failed",
    "quiet",
    "started",
    "busy",
  ]),
  match: z.string().optional(),
  skipped: z.boolean().optional(),
});
export interface PlanView {
  monitoring?:
    | Pick<Monitor, "id" | "last" | "failed" | "daily" | "weekly" | "expires">
    | undefined;
  report?: Monitor | undefined;
  revision: number;
  through: number;
  profile: string;
  rules: Rule[];
  observed: number;
  assignments?: string[] | undefined;
}
export const planView: z.ZodType<PlanView> = z.object({
  monitoring: scheduleSchema.optional(),
  report: monitorSchema.optional(),
  revision,
  through: z.number(),
  profile: z.string(),
  rules: ruleSchema.array(),
  observed: z.number(),
  assignments: z.array(z.string()).optional(),
});
