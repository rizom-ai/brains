import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { AuthUser } from "./runtime-schema";

export type AuthUserStatus = AuthUser["status"];

/**
 * Whether a person may come in. Deleting a suspended person removes the row,
 * so there is no state for it. The guards that keep the last active admin and
 * the personal Anchor are part of the write itself, in the user store.
 */
export const userStatusMachine: StateMachine<
  AuthUserStatus,
  "accept" | "withdraw" | "activate" | "suspend" | "invite"
> = defineStateMachine({
  name: "auth user",
  initial: ["invited", "active", "suspended"],
  states: ["invited", "active", "suspended"],
  steps: {
    /** They completed the setup they were sent. */
    accept: { from: ["invited"], to: "active" },
    /** Their invitation was cancelled before they came in. */
    withdraw: { from: ["invited"], to: "suspended" },
    activate: { from: ["invited", "suspended"], to: "active" },
    suspend: { from: ["invited", "active"], to: "suspended" },
    invite: { from: ["active", "suspended"], to: "invited" },
  },
});

/** The step an admin takes to give someone this status. */
export const stepToStatus: Readonly<
  Record<AuthUserStatus, "activate" | "suspend" | "invite">
> = { active: "activate", suspended: "suspend", invited: "invite" };
