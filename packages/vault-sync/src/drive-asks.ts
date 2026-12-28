import { parseEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";

type AskSourceSchema = z.ZodObject<{
  title: z.ZodString;
  path: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  address: z.ZodCatch<z.ZodOptional<z.ZodString>>;
  excerpt: z.ZodOptional<z.ZodString>;
}>;

const askSourceSchema: AskSourceSchema = z.object({
  title: z.string(),
  /** Its file, as a path below the drive's root, when the brain names one. */
  path: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  /**
   * Its entry's address when it is another brain's: `@yeehaa.io/post/x`.
   * One that is not such an address is left out, and the source kept.
   */
  address: z
    .string()
    .refine((written) => parseEntryAddress(written)?.brain !== undefined)
    .optional()
    .catch(undefined),
  excerpt: z.string().optional(),
});

/** A source of an answer: a file, an address, or just a name. */
export type AskSource = z.output<AskSourceSchema>;

type AskConfirmationSchema = z.ZodObject<{
  id: z.ZodString;
  summary: z.ZodString;
  preview: z.ZodOptional<z.ZodString>;
}>;

const askConfirmationSchema: AskConfirmationSchema = z.object({
  id: z.string().min(1),
  summary: z.string(),
  preview: z.string().optional(),
});

/** A change the brain waits to make until the person says yes or no. */
export type AskConfirmation = z.output<AskConfirmationSchema>;

type AskTurnSchema = z.ZodObject<{
  conversation: z.ZodString;
  text: z.ZodString;
  error: z.ZodOptional<z.ZodString>;
  sources: z.ZodArray<AskSourceSchema>;
  confirmations: z.ZodArray<AskConfirmationSchema>;
}>;

export const askTurnSchema: AskTurnSchema = z.object({
  /** The conversation it was in, to name for the next question. */
  conversation: z.string().min(1),
  text: z.string(),
  /** Set when the turn failed in the brain. */
  error: z.string().optional(),
  sources: z.array(askSourceSchema),
  confirmations: z.array(askConfirmationSchema),
});

/** What the brain answered to one question or one yes-or-no. */
export type AskTurn = z.output<AskTurnSchema>;

/** What came back from asking the brain. */
export type AskOutcome =
  | { status: "ok"; turn: AskTurn }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it could be asked. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };
