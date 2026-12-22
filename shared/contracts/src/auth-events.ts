import { z } from "@brains/utils/zod";
import { defineChannel, type Channel } from "./channel";

export const authIdentityLinkedPayloadSchema: z.ZodObject<{
  userId: z.ZodString;
  identityId: z.ZodString;
  type: z.ZodString;
}> = z.object({
  userId: z.string().min(1),
  identityId: z.string().min(1),
  type: z.string().min(1),
});

export type AuthIdentityLinkedPayload = z.output<
  typeof authIdentityLinkedPayloadSchema
>;

/**
 * An identity became a person's because a brain they linked speaks for it,
 * such as their Matrix account there. It names the identity and never its
 * address; whoever keeps per-account state reads the rest from the auth
 * backend.
 */
export const authIdentityLinkedChannel: Channel<
  AuthIdentityLinkedPayload,
  unknown,
  "auth:identity-linked"
> = defineChannel("auth:identity-linked", authIdentityLinkedPayloadSchema);
