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
export const assignmentRequest: z.ZodType<{
  roomId: string;
  expectedUserId: string;
  assignment: RoomAssignmentAction;
}> = z.strictObject({
  roomId: z.string().min(1).max(500),
  expectedUserId: z.string().min(1),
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
