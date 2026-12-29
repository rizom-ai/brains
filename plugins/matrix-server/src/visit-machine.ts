import type { RoomInvitation } from "@brains/contracts";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

/**
 * How far a team is into a room another team asked it into. The homeserver
 * knows of the invitation until the brain joins; from then on, until someone
 * of the team is in, the brain keeps it itself.
 */
export type VisitState = "invited" | "coming-in" | "in" | "out";

export const visitMachine: StateMachine<
  VisitState,
  "accept" | "arrive" | "turn-down"
> = defineStateMachine({
  name: "visit to another team's room",
  initial: ["invited"],
  states: ["invited", "coming-in", "in", "out"],
  steps: {
    /** Also again, where the brain stopped before anyone came in. */
    accept: { from: ["invited", "coming-in"], to: "coming-in" },
    arrive: { from: ["coming-in"], to: "in" },
    "turn-down": { from: ["invited", "coming-in"], to: "out" },
  },
});

/** An invitation whose answer is not through yet, by its room. */
export const acceptedInvitationSchema: z.ZodType<
  RoomInvitation,
  RoomInvitation
> = z.object({
  roomId: z.string().min(1),
  name: z.string().min(1),
  from: z.string().min(1),
  team: z.object({ id: z.string().min(1), name: z.string().min(1) }),
});
