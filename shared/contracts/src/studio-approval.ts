import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/** An authenticated turn needs its caller's attention. Never send tool inputs or conversation text. */
export const studioApprovalRequested: BusContract<
  z.ZodObject<{ userId: z.ZodString }>,
  z.ZodVoid,
  "command"
> = defineBusContract({
  channel: "studio:approval-requested",
  request: z.object({ userId: z.string().min(1) }),
  response: z.void(),
  delivery: "command",
});
