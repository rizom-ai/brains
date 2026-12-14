import { z } from "@brains/utils/zod";

/** Fixed, first-party surfaces. Never accept a form or its destination from a plugin. */
export const connectionIds: readonly [
  "slack",
  "matrix",
  "mail",
  "newsletter",
  "publishing",
] = ["slack", "matrix", "mail", "newsletter", "publishing"];
export type ConnectionId = (typeof connectionIds)[number];
export function connectionPath(id: ConnectionId): string {
  return `/api/connections/${id}`;
}

export interface ConnectionDetails {
  identity: string;
  channels?: string[] | undefined;
  requireMention?: boolean | undefined;
  allowDMs?: boolean | undefined;
  captureUrls?: boolean | undefined;
  sender?: string | undefined;
  segment?: string | undefined;
  provider?: string | undefined;
}
export interface ConnectionView {
  management: "owner" | "missing-key" | "operator";
  revision: number;
  state: "empty" | "paused" | "saved" | "started" | "stopped";
  details: ConnectionDetails | null;
  prerequisite?: string | undefined;
  verified?: string | undefined;
}
export const connectionViewSchema: z.ZodType<ConnectionView> = z.strictObject({
  management: z.enum(["owner", "missing-key", "operator"]),
  revision: z.number().int().nonnegative(),
  state: z.enum(["empty", "paused", "saved", "started", "stopped"]),
  details: z
    .strictObject({
      identity: z.string(),
      channels: z.array(z.string()).optional(),
      requireMention: z.boolean().optional(),
      allowDMs: z.boolean().optional(),
      captureUrls: z.boolean().optional(),
      sender: z.string().optional(),
      segment: z.string().optional(),
      provider: z.string().optional(),
    })
    .nullable(),
  prerequisite: z.string().optional(),
  verified: z.string().optional(),
});

export type ConnectionChange = { revision: number } & (
  | { action: "test" | "save"; input: unknown }
  | { action: "pause" | "resume" | "disconnect" }
);
const revision = z.number().int().nonnegative();
export const connectionChangeSchema: z.ZodType<ConnectionChange> = z.union([
  z.strictObject({
    revision,
    action: z.enum(["test", "save"]),
    input: z.unknown(),
  }),
  z.strictObject({
    revision,
    action: z.enum(["pause", "resume", "disconnect"]),
  }),
]);
