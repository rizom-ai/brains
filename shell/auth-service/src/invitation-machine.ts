import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type {
  AuthInvitationDeliveryAttemptState,
  AuthInvitationState,
} from "./invitation-schema";

/**
 * An invitation from the moment it is stored until its person is in. Web and
 * worker both send, expire and recover invitations while an admin resends or
 * cancels them, so each write is conditional on the states its step names.
 */
export const invitationMachine: StateMachine<
  AuthInvitationState,
  | "start"
  | "deliver"
  | "confirm"
  | "fail"
  | "restore"
  | "recover"
  | "resend"
  | "expire"
  | "cancel"
  | "claim"
> = defineStateMachine({
  name: "invitation",
  initial: ["pending"],
  states: [
    "pending",
    "sending",
    "sent",
    "claimed",
    "expired",
    "cancelled",
    "failed",
  ],
  steps: {
    start: { from: ["pending"], to: "sending" },
    deliver: { from: ["sending"], to: "sent" },
    /** An admin says they handed the link over themselves. */
    confirm: { from: ["pending"], to: "sent" },
    fail: { from: ["sending"], to: "failed" },
    /** A restored database cannot say whether the link went out. */
    restore: { from: ["pending", "sending"], to: "failed" },
    /** The process that was sending it stopped: a new link starts over. */
    recover: { from: ["pending", "sending"], to: "pending" },
    resend: {
      from: ["pending", "sending", "sent", "expired", "failed"],
      to: "pending",
    },
    expire: { from: ["pending", "sending", "sent", "failed"], to: "expired" },
    cancel: {
      from: ["pending", "sending", "sent", "expired", "failed"],
      to: "cancelled",
    },
    claim: { from: ["sent"], to: "claimed" },
  },
});

/** One try at delivering an invitation's link. */
export const deliveryAttemptMachine: StateMachine<
  AuthInvitationDeliveryAttemptState,
  "start" | "deliver" | "confirm" | "fail" | "end"
> = defineStateMachine({
  name: "invitation delivery attempt",
  initial: ["queued"],
  states: ["queued", "sending", "sent", "failed"],
  steps: {
    start: { from: ["queued"], to: "sending" },
    deliver: { from: ["sending"], to: "sent" },
    confirm: { from: ["queued"], to: "sent" },
    fail: { from: ["sending"], to: "failed" },
    /** Its outcome no longer counts: it was interrupted or replaced. */
    end: { from: ["queued", "sending"], to: "failed" },
  },
});
