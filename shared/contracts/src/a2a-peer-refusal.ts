import { z } from "@brains/utils/zod";

export type PeerRefusedSchema = z.ZodObject<{
  status: z.ZodLiteral<"refused">;
  code: z.ZodString;
  error: z.ZodString;
}>;

/** Why a peer was not asked, or why its answer could not be read. */
export const peerRefusedSchema: PeerRefusedSchema = z.object({
  status: z.literal("refused"),
  code: z.string(),
  error: z.string(),
});
