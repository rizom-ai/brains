import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** `none`: the room has no door, and nothing of one is left in it. */
export type DoorState = "none" | "open" | "stopped" | "ended";

/**
 * What becomes of a room's door. The brain stops it by itself when its
 * channel or its room is not the team's any more; an admin ends it. What
 * came through stays in the room until it is dropped.
 */
export const doorMachine: StateMachine<
  DoorState,
  "connect" | "stop" | "disconnect" | "drop"
> = defineStateMachine({
  name: "room door",
  initial: ["none"],
  states: ["none", "open", "stopped", "ended"],
  steps: {
    connect: { from: ["none", "stopped", "ended"], to: "open" },
    stop: { from: ["open"], to: "stopped" },
    disconnect: { from: ["open", "stopped"], to: "ended" },
    drop: { from: ["stopped", "ended"], to: "none" },
  },
});
