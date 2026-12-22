import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type MatrixBotCredentialsRequestSchema = z.ZodObject<{
  purpose: z.ZodOptional<z.ZodEnum<{ chat: "chat" }>>;
  directMessages: z.ZodOptional<z.ZodBoolean>;
}>;
type MatrixBotCredentialsSchema = z.ZodObject<{
  userId: z.ZodString;
  password: z.ZodString;
  deviceId: z.ZodOptional<z.ZodString>;
  recoveryKey: z.ZodOptional<z.ZodString>;
}>;

const matrixBotCredentialsRequestSchema: MatrixBotCredentialsRequestSchema =
  z.object({
    /**
     * "chat" when the chat interface asks before it starts: it gets the
     * bot's encryption with the password, and a refusal while that is still
     * being set up, so it tries again. Delivery asks without a purpose.
     */
    purpose: z.enum(["chat"]).optional(),
    /**
     * Whether the chat answers direct messages, so the homeserver plugin
     * opens people's chats with the bot only when it will join them.
     */
    directMessages: z.boolean().optional(),
  });

export const matrixBotCredentialsSchema: MatrixBotCredentialsSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(1),
  /**
   * The device the chat logs in as for this start, with the recovery key of
   * the bot's encryption; both or neither, absent while the chat runs
   * without encryption.
   */
  deviceId: z.string().min(1).optional(),
  recoveryKey: z.string().min(1).optional(),
});

export type MatrixBotCredentials = z.output<typeof matrixBotCredentialsSchema>;

/**
 * The brain's Matrix bot account on its own homeserver, answered in every
 * process by the plugin that owns the homeserver, so the chat interface logs
 * in and delivers without a password in its configuration.
 */
export const matrixBotCredentialsContract: BusContract<
  MatrixBotCredentialsRequestSchema,
  MatrixBotCredentialsSchema,
  "request"
> = defineBusContract({
  channel: "matrix:bot-credentials",
  request: matrixBotCredentialsRequestSchema,
  response: matrixBotCredentialsSchema,
  delivery: "request",
});

/** The localpart every brain's bot uses, so a peer's bot is `@_brain:<peer>`. */
export const BRAIN_BOT_LOCALPART = "_brain";

/** Whether a Matrix user id belongs to a brain's bot, on any server. */
export function isBrainBotUserId(userId: string): boolean {
  const prefix = `@${BRAIN_BOT_LOCALPART}:`;
  return userId.startsWith(prefix) && userId.length > prefix.length;
}
