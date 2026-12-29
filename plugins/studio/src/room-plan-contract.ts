import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import { askSchema, type RoomAsk } from "./room-asks";
import { monitorSchema, scheduleSchema, type Monitor } from "./project-monitor";
import { proposal, reply, type Proposal } from "./chat-request";
const revision = z.number().int().nonnegative();
const roomId = z.string().min(1).max(500);
/** Marks a change to followed sources as looked at, in For you and in Chat. */
export function evidenceKey(monitorId: string, changed: number): string {
  return `evidence:${monitorId}/${changed}`;
}
/** Marks a reply to a request as seen, in For you and in Chat. */
export function replyKey(reply: { roomId: string; id: string }): string {
  return `reply:${reply.roomId}/${reply.id}`;
}
export const followSchema: z.ZodType<{
  session: string;
  /** What each requirement number stands for, in the reviewer's order. */
  requirements?: string[] | undefined;
  sources: {
    entityType: string;
    id: string;
    updated?: string | undefined;
    requirements?: number[] | undefined;
  }[];
}> = z.strictObject({
  session: roomId,
  requirements: z.array(z.string().min(1).max(160)).max(30).optional(),
  sources: z
    .array(
      z.strictObject({
        entityType: z.string().min(1).max(60),
        id: roomId,
        updated: z.string().max(80).optional(),
        requirements: z
          .array(z.number().int().min(1).max(30))
          .max(30)
          .optional(),
      }),
    )
    .min(1)
    .max(41),
});
export type PlanAction =
  | { kind: "read" }
  /** Take something off their list, or put it back. */
  | { kind: "done"; key: string; on: boolean }
  | {
      kind: "monitor";
      follow?: z.infer<typeof followSchema> | undefined;
      revision: number;
      project: string;
      first: number;
      weekly: number;
    }
  | { kind: "report"; id: string }
  | { kind: "unmonitor"; revision: number; id: string }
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
    kind: z.literal("done"),
    key: z.string().min(1).max(1100),
    on: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("monitor"),
    follow: followSchema.optional(),
    revision,
    project: z.string().min(1).max(160),
    first: z.number().int().positive(),
    weekly: z.number().int().positive(),
  }),
  z.strictObject({ kind: z.literal("report"), id: z.uuid() }),
  z.strictObject({
    kind: z.literal("unmonitor"),
    revision,
    id: z.uuid(),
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
export type RuleStatus =
  | "scheduled"
  | "checking"
  | "matched"
  | "failed"
  | "quiet"
  | "started"
  | "busy";
const everyStatus: readonly RuleStatus[] = [
  "scheduled",
  "checking",
  "matched",
  "failed",
  "quiet",
  "started",
  "busy",
];
/**
 * One check of a rule after another. A check is claimed before it runs, and
 * how it went is written only while that claim stands. One cut short by a
 * restart stays claimed until the next is due, and is never run again.
 */
export const ruleMachine: StateMachine<
  RuleStatus,
  "claim" | "skip" | "match" | "rest" | "start" | "defer" | "fail"
> = defineStateMachine({
  name: "room rule",
  initial: ["scheduled"],
  states: everyStatus,
  steps: {
    claim: { from: everyStatus, to: "checking" },
    /** Due, with nothing new to look at. */
    skip: { from: everyStatus, to: "quiet" },
    match: { from: ["checking"], to: "matched" },
    rest: { from: ["checking"], to: "quiet" },
    /** A scheduled analysis runs on its own from here. */
    start: { from: ["checking"], to: "started" },
    defer: { from: ["checking"], to: "busy" },
    fail: { from: ["checking"], to: "failed" },
  },
});
export interface Rule {
  id: string;
  roomId: string;
  topic: string;
  next: number;
  remaining: number;
  cadence?: "daily" | "weekly" | undefined;
  status: RuleStatus;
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
  status: z.enum(ruleMachine.states),
  match: z.string().optional(),
  skipped: z.boolean().optional(),
});
export interface PlanView {
  proposal?: Proposal | undefined;
  replies?: z.infer<typeof reply>[] | undefined;
  monitoring?:
    | (Pick<
        Monitor,
        "id" | "last" | "failed" | "daily" | "weekly" | "expires"
      > & {
        /** When the latest daily briefing was prepared, once there is one. */
        ready?: number | undefined;
        changed?: number | undefined;
        /** The requirements to look at again, by name. */
        requirements?: string[] | undefined;
        session?: string | undefined;
      })
    | undefined;
  report?: Monitor | undefined;
  revision: number;
  profile: string;
  rules: Rule[];
  /** The messages that wait for their answer. */
  asks: RoomAsk[];
  /** What they took off their list. */
  done: string[];
  assignments?: string[] | undefined;
}
export const planView: z.ZodType<PlanView> = z.object({
  monitoring: scheduleSchema
    .and(
      z.object({
        ready: z.number().optional(),
        changed: z.number().optional(),
        requirements: z.string().array().optional(),
        session: roomId.optional(),
      }),
    )
    .optional(),
  report: monitorSchema.optional(),
  proposal: proposal.optional(),
  replies: reply.array().optional(),
  revision,
  profile: z.string(),
  rules: ruleSchema.array(),
  asks: askSchema.array(),
  done: z.array(z.string()),
  assignments: z.array(z.string()).optional(),
});
