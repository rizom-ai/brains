import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

export type PermissionLevelSchema = z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}>;

type ConnectedBrainsResponseSchema = z.ZodObject<{
  brains: z.ZodArray<z.ZodObject<{ domain: z.ZodString; name: z.ZodString }>>;
}>;

/**
 * The brains a person may link to: the approved, non-archived ones this
 * brain is connected with, as that person may see them, each by its domain
 * and the name this brain shows it under.
 */
export const connectedBrainsContract: BusContract<
  z.ZodObject<{ userPermissionLevel: PermissionLevelSchema }>,
  ConnectedBrainsResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent-discovery:brains",
  request: z.object({
    /** The level of the person asking, here. */
    userPermissionLevel: z.enum(["admin", "trusted", "public"]),
  }),
  response: z.object({
    brains: z.array(z.object({ domain: z.string().min(1), name: z.string() })),
  }),
  delivery: "request",
});

export type ConnectedBrains = z.output<typeof connectedBrainsContract.response>;

/** A private, account-owned review. Never the guest or Studio transport. */
export const consultationInterfaceType = "web-chat-consultation";

/** Local directory lookup only. Does not contact peers or mint an approval. */
export const consultationPeersContract: BusContract<
  z.ZodObject<{ question: z.ZodString }>,
  ConnectedBrainsResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent:consultation-peers",
  request: z.object({ question: z.string().trim().min(1).max(4000) }),
  response: connectedBrainsContract.response,
  delivery: "request",
});
