import { z } from "@brains/utils/zod";

export type RoomAssignmentAction =
  | { action: "start"; id: string; instruction: string }
  | { action: "check" }
  | { action: "cancel" | "clear"; id: string };
export interface RoomAssignmentView {
  state:
    | "idle"
    | "busy"
    | "unavailable"
    | "working"
    | "ready"
    | "failed"
    | "cancelled";
  id?: string | undefined;
  instruction?: string | undefined;
  result?: string | undefined;
  count?: number | undefined;
  partial?: boolean | undefined;
}
export const roomAssignmentView: z.ZodType<RoomAssignmentView> = z.object({
  state: z.enum([
    "idle",
    "busy",
    "unavailable",
    "working",
    "ready",
    "failed",
    "cancelled",
  ]),
  id: z.uuid().optional(),
  instruction: z.string().optional(),
  result: z.string().optional(),
  count: z.number().optional(),
  partial: z.boolean().optional(),
});
export function canDelegate(
  fields: Record<string, unknown>,
  owner: string,
): boolean {
  const owners = fields["owner"];
  if (!Array.isArray(owners) || owners.length !== 1) return false;
  const member: unknown = owners[0];
  return (
    (typeof member === "object" && member && "id" in member
      ? member.id
      : member) === `user:${owner}` &&
    ["proposed", "working"].includes(String(fields["status"]))
  );
}
export interface AssignmentOrigin {
  id: string;
  hash: string;
  confirmed: true;
}
export const assignmentRequest: z.ZodType<{
  origin?: AssignmentOrigin | undefined;
  roomId: string;
  expectedUserId: string;
  assignment: RoomAssignmentAction;
}> = z.strictObject({
  roomId: z.string().min(1).max(500),
  expectedUserId: z.string().min(1),
  origin: z
    .strictObject({
      id: z.string().min(1).max(500),
      hash: z.string().min(1).max(200),
      confirmed: z.literal(true),
    })
    .optional(),
  assignment: z.discriminatedUnion("action", [
    z.strictObject({
      action: z.literal("start"),
      id: z.uuid(),
      instruction: z.string().trim().min(1).max(1200),
    }),
    z.strictObject({ action: z.literal("check") }),
    z.strictObject({ action: z.enum(["cancel", "clear"]), id: z.uuid() }),
  ]),
});

export const ASSIGNMENT_UPDATE_MAX_LENGTH = 12_000;
/** What its owner posts about it, in words they read first. */
export interface AssignmentUpdate {
  id: string;
  /** How it stood when they read it. */
  state: "working" | "ready" | "failed" | "cancelled";
  sendId: string;
  text: string;
  confirmed: true;
  thread?: string | undefined;
}
export const assignmentUpdateRequest: z.ZodType<{
  roomId: string;
  expectedUserId: string;
  update: AssignmentUpdate;
}> = z.strictObject({
  roomId: z.string().min(1).max(500),
  expectedUserId: z.string().min(1),
  update: z.strictObject({
    id: z.uuid(),
    state: z.enum(["working", "ready", "failed", "cancelled"]),
    sendId: z.uuid(),
    text: z.string().trim().min(1).max(ASSIGNMENT_UPDATE_MAX_LENGTH),
    confirmed: z.literal(true),
    thread: z.string().min(1).max(500).optional(),
  }),
});
