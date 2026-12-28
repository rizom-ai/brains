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

/** A full Matrix user id: `@localpart:server`, with an optional port. */
export const MATRIX_USER_ID_PATTERN: RegExp =
  /^@[a-z0-9._=/+-]+:[A-Za-z0-9.-]+(:[0-9]+)?$/;
export const matrixUserIdSchema: z.ZodString = z
  .string()
  .trim()
  .regex(MATRIX_USER_ID_PATTERN);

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

type MatrixEncryptRequestSchema = z.ZodObject<{
  recipient: z.ZodString;
  message: z.ZodOptional<
    z.ZodObject<{
      roomId: z.ZodString;
      content: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    }>
  >;
}>;
type MatrixEncryptAnswerSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ status: z.ZodLiteral<"ready"> }>,
    z.ZodObject<{
      status: z.ZodLiteral<"encrypted">;
      content: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"off"> }>,
    z.ZodObject<{ status: z.ZodLiteral<"no-device"> }>,
  ]
>;

const matrixEncryptRequestSchema: MatrixEncryptRequestSchema = z.object({
  /** Who must be able to read it: one Matrix user id. */
  recipient: z.string().min(1),
  /** Left out to ask only whether a message to them could be encrypted. */
  message: z
    .object({
      roomId: z.string().min(1),
      content: z.record(z.string(), z.unknown()),
    })
    .optional(),
});

const matrixEncryptAnswerSchema: MatrixEncryptAnswerSchema =
  z.discriminatedUnion("status", [
    z.object({ status: z.literal("ready") }),
    /** The content of the `m.room.encrypted` event to send in the room. */
    z.object({
      status: z.literal("encrypted"),
      content: z.record(z.string(), z.unknown()),
    }),
    /** The bot chats without encryption. */
    z.object({ status: z.literal("off") }),
    /** The recipient has no device that could ever read it. */
    z.object({ status: z.literal("no-device") }),
  ]);

/**
 * Encrypt a message from the brain's bot. Only the main process holds the
 * bot's crypto, so a job worker's request crosses to it; the asker sends the
 * result itself, which keeps its own protection against sending twice. Fails
 * while the bot's encryption is still starting: ask again later, and never
 * send the message unencrypted instead.
 */
export const matrixEncryptContract: BusContract<
  MatrixEncryptRequestSchema,
  MatrixEncryptAnswerSchema,
  "request"
> = defineBusContract({
  channel: "matrix:encrypt",
  request: matrixEncryptRequestSchema,
  response: matrixEncryptAnswerSchema,
  delivery: "request",
});

export type MatrixEncryptRequest = z.output<typeof matrixEncryptRequestSchema>;
export type MatrixEncryptAnswer = z.output<typeof matrixEncryptAnswerSchema>;

/** The localpart every brain's bot uses, so a peer's bot is `@_brain:<peer>`. */
export const BRAIN_BOT_LOCALPART = "_brain";

/** Whether a Matrix user id belongs to a brain's bot, on any server. */
export function isBrainBotUserId(userId: string): boolean {
  const prefix = `@${BRAIN_BOT_LOCALPART}:`;
  return userId.startsWith(prefix) && userId.length > prefix.length;
}
