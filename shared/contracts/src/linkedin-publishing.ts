import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type LinkedInPublishingTokenRequestSchema = z.ZodObject<Record<string, never>>;

type LinkedInPublishingTokenResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"connected">;
      accessToken: z.ZodString;
      organizationId: z.ZodOptional<z.ZodString>;
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-connected"> }>,
    z.ZodObject<{ status: z.ZodLiteral<"expired"> }>,
  ],
  "status"
>;

/**
 * The token the brain publishes to LinkedIn with: the Anchor's publishing
 * connection, read at publish time so a new connection applies to the next
 * post. The answer never leaves the brain's process.
 */
export const linkedInPublishingTokenContract: BusContract<
  LinkedInPublishingTokenRequestSchema,
  LinkedInPublishingTokenResponseSchema,
  "request"
> = defineBusContract({
  channel: "linkedin-publishing:token",
  request: z.object({}),
  response: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("connected"),
      accessToken: z.string().min(1),
      /** The organization posts go out as; without it, the member. */
      organizationId: z.string().min(1).optional(),
    }),
    z.object({ status: z.literal("not-connected") }),
    z.object({ status: z.literal("expired") }),
  ]),
  delivery: "request",
});

export type LinkedInPublishingToken =
  z.output<LinkedInPublishingTokenResponseSchema>;
