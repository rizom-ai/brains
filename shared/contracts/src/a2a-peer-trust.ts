import { z } from "@brains/utils/zod";
import { defineChannel, type Channel } from "./channel";

/**
 * The runtime-state namespace that holds which peers this brain may
 * contact: one record per approved peer, keyed by its domain. It is runtime
 * state so that nothing written as content can approve a peer; the agent
 * directory writes it and the A2A client reads it.
 */
export const A2A_CONTACT_APPROVALS_NAMESPACE = "a2a.contact-approvals";

type A2AContactApprovalSchema = z.ZodObject<{
  approvedAt: z.ZodString;
  approvedBy: z.ZodOptional<z.ZodString>;
}>;

/** An admin's approval of this brain contacting a peer. */
export const a2aContactApprovalSchema: A2AContactApprovalSchema = z.object({
  approvedAt: z.string(),
  /** The user who approved, when a signed-in user did. */
  approvedBy: z.string().optional(),
});

export type A2AContactApproval = z.output<typeof a2aContactApprovalSchema>;

export const a2aPeerTrustChangedPayloadSchema: z.ZodObject<{
  domain: z.ZodString;
  level: z.ZodEnum<{ trusted: "trusted"; public: "public" }>;
}> = z.object({
  domain: z.string().min(1),
  level: z.enum(["trusted", "public"]),
});

export type A2APeerTrustChangedPayload = z.output<
  typeof a2aPeerTrustChangedPayloadSchema
>;

/**
 * A peer brain's inbound trust changed: granted at `trusted`, or revoked
 * back to `public`. Heard by what keeps per-peer state, such as the room a
 * homeserver keeps for each trusted peer.
 */
export const a2aPeerTrustChangedChannel: Channel<
  A2APeerTrustChangedPayload,
  unknown,
  "a2a:peer-trust-changed"
> = defineChannel("a2a:peer-trust-changed", a2aPeerTrustChangedPayloadSchema);
