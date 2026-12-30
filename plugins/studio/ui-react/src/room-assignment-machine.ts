import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { RoomAssignmentView } from "../../src/room-assignment-contract";

/** What is known of the person's question about a room. */
export type AssignmentPanel =
  | { kind: "checking" }
  | { kind: "shown"; view: RoomAssignmentView }
  /** Asked, stopped or cleared, and not confirmed yet. */
  | { kind: "saving"; view: RoomAssignmentView }
  /** The answer was lost, so only its status may be read, not sent again. */
  | { kind: "unconfirmed" };

export const assignmentPanelMachine: StateMachine<
  AssignmentPanel["kind"],
  "show" | "save" | "lose"
> = defineStateMachine({
  name: "room assignment panel",
  initial: ["checking"],
  states: ["checking", "shown", "saving", "unconfirmed"],
  steps: {
    show: {
      from: ["checking", "shown", "saving", "unconfirmed"],
      to: "shown",
    },
    save: { from: ["shown"], to: "saving" },
    lose: { from: ["checking", "shown", "saving"], to: "unconfirmed" },
  },
});

const move = (
  panel: AssignmentPanel,
  step: Parameters<typeof assignmentPanelMachine.next>[1],
  next: AssignmentPanel,
): AssignmentPanel => stepped(assignmentPanelMachine, panel, step, next);

export const saving = (panel: AssignmentPanel): AssignmentPanel =>
  panel.kind === "shown"
    ? move(panel, "save", { kind: "saving", view: panel.view })
    : panel;

export const shown =
  (view: RoomAssignmentView) =>
  (panel: AssignmentPanel): AssignmentPanel =>
    move(panel, "show", { kind: "shown", view });

/** Not saving any more, with nothing newer to show. */
export const unchanged = (panel: AssignmentPanel): AssignmentPanel =>
  panel.kind === "saving"
    ? move(panel, "show", { kind: "shown", view: panel.view })
    : panel;

export const unconfirmed = (panel: AssignmentPanel): AssignmentPanel =>
  move(panel, "lose", { kind: "unconfirmed" });
