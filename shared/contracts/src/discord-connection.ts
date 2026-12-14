import { z } from "@brains/utils/zod";

export const DISCORD_CONNECTION_PATH = "/api/connections/discord";

export interface DiscordOptions {
  allowedChannels: string[];
  requireMention: boolean;
  allowDMs: boolean;
  useThreads: boolean;
  captureUrls: boolean;
}

const options = {
  allowedChannels: z.array(z.string()),
  requireMention: z.boolean(),
  allowDMs: z.boolean(),
  useThreads: z.boolean(),
  captureUrls: z.boolean(),
};

/** A browser session only. Never place a connection mutation on the agent tool surface. */
export type DiscordChange =
  | { action: "disconnect" | "pause" | "resume"; revision: number }
  | {
      action: "test" | "save";
      revision: number;
      botToken?: string | undefined;
      options: DiscordOptions;
    };
const revision = z.number().int().nonnegative();
export const discordChangeSchema: z.ZodType<DiscordChange> = z.union([
  z.strictObject({
    action: z.enum(["disconnect", "pause", "resume"]),
    revision,
  }),
  z.strictObject({
    action: z.enum(["test", "save"]),
    revision,
    botToken: z.string().trim().min(1).max(512).regex(/^\S+$/).optional(),
    options: z.strictObject({
      ...options,
      // Empty is a wildcard in deployment config. Never let an empty form grant it.
      allowedChannels: z
        .array(z.string().regex(/^\d{17,20}$/))
        .min(1)
        .max(20),
    }),
  }),
]);

export interface DiscordConnectionView {
  management: "operator" | "owner" | "missing-key" | "unavailable";
  revision: number;
  listening: boolean;
  paused?: boolean | undefined;
  applicationId: string | null;
  options: DiscordOptions | null;
  /** A successful Discord API check, not a delivery receipt. */
  verifiedApplication?: string | undefined;
}

export const discordConnectionViewSchema: z.ZodType<DiscordConnectionView> =
  z.strictObject({
    management: z.enum(["operator", "owner", "missing-key", "unavailable"]),
    revision,
    listening: z.boolean(),
    paused: z.boolean().optional(),
    applicationId: z.string().nullable(),
    options: z.strictObject(options).nullable(),
    verifiedApplication: z.string().optional(),
  });
