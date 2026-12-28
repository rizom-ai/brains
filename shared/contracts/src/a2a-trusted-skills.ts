import { z } from "@brains/utils/zod";
import { peerRefusedSchema, type PeerRefusedSchema } from "./a2a-peer-refusal";
import { defineBusContract, type BusContract } from "./bus-contract";

/** The JSON-RPC method a brain asks a peer for its fuller, signed-caller Agent Card with. */
export const A2A_EXTENDED_CARD_METHOD = "agent/getAuthenticatedExtendedCard";

type TrustedSkillSchema = z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  description: z.ZodString;
  tags: z.ZodArray<z.ZodString>;
}>;

/** One skill a peer shows only the brains it trusts, as its card lists it. */
export const trustedSkillSchema: TrustedSkillSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
});

export type TrustedSkill = z.output<typeof trustedSkillSchema>;

type TrustedSkillsAskResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      skills: z.ZodArray<TrustedSkillSchema>;
    }>,
    PeerRefusedSchema,
  ]
>;

/**
 * What asking a peer for its trusted-only skills comes to: the skills its
 * fuller card lists beyond its public one (none when it does not trust this
 * brain or offers no fuller card), or why the peer was not asked or could
 * not be read.
 */
export const trustedSkillsAskResponseSchema: TrustedSkillsAskResponseSchema =
  z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      skills: z.array(trustedSkillSchema),
    }),
    peerRefusedSchema,
  ]);

export type TrustedSkillsAskResponse = z.output<
  typeof trustedSkillsAskResponseSchema
>;

/** Ask a saved, approved peer for the skills it shows only brains it trusts. */
export const a2aTrustedSkillsContract: BusContract<
  z.ZodObject<{ agent: z.ZodString }>,
  TrustedSkillsAskResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:trusted-skills:get",
  request: z.object({ agent: z.string().min(1) }),
  response: trustedSkillsAskResponseSchema,
  delivery: "request",
});
