import { z } from "@brains/utils/zod";
import { guestPresetSchema } from "./guest-preset";

type WebChatConfigSchema = z.ZodObject<{
  routePath: z.ZodDefault<z.ZodString>;
  apiPath: z.ZodDefault<z.ZodString>;
  guest: z.ZodOptional<typeof guestPresetSchema>;
  networkConsultation: z.ZodOptional<z.ZodBoolean>;
}>;

export const webChatConfigSchema: WebChatConfigSchema = z.object({
  routePath: z.string().default("/ask"),
  apiPath: z.string().default("/api/chat"),
  /**
   * Guest chat. Unset, it is open while the brain's budget has money left;
   * set, even to false, the configuration decides.
   */
  guest: guestPresetSchema.optional(),
  /** Off unless the operator enables account-reviewed public questions. */
  networkConsultation: z.boolean().optional(),
});

export type WebChatConfig = z.output<typeof webChatConfigSchema>;
export type WebChatConfigInput = z.input<typeof webChatConfigSchema>;

export const webChatInterfaceType = "web-chat";
