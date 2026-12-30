import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type QueuedMessageState = "waiting" | "picked-up" | "left-out";
export type WaitingRecordState = "kept" | "marked" | "answering";
export type QueueInstanceState =
  "idle" | "alive" | "connected" | "leaving" | "left";

/**
 * This instance, as the owner of a queue. It hands out turns until it is
 * leaving, and answers for crashed instances only while it is connected.
 */
export const queueInstanceMachine: StateMachine<
  QueueInstanceState,
  "start" | "connect" | "leave" | "finish"
> = defineStateMachine({
  name: "queue instance",
  initial: ["idle"],
  states: ["idle", "alive", "connected", "leaving", "left"],
  steps: {
    /** It says it is alive from here on. */
    start: { from: ["idle", "left"], to: "alive" },
    /** The platforms can be reached; again after a connection was lost. */
    connect: { from: ["alive", "connected"], to: "connected" },
    leave: { from: ["idle", "alive", "connected"], to: "leaving" },
    /** Its senders were told, or there was no more time for it. */
    finish: { from: ["leaving"], to: "left" },
  },
});

/**
 * A message in this instance's queue. Its wait ends once: with a turn that
 * takes it, or with a notice that says it was left out.
 */
export const queuedMessageMachine: StateMachine<
  QueuedMessageState,
  "pick-up" | "leave-out"
> = defineStateMachine({
  name: "queued message",
  initial: ["waiting"],
  states: ["waiting", "picked-up", "left-out"],
  steps: {
    "pick-up": { from: ["waiting"], to: "picked-up" },
    "leave-out": { from: ["waiting"], to: "left-out" },
  },
});

/**
 * Its record on disk, which every instance reads. The record goes once the
 * wait has ended and the sender has been told what there was to tell.
 */
export const waitingRecordMachine: StateMachine<
  WaitingRecordState,
  "mark" | "answer"
> = defineStateMachine({
  name: "waiting message",
  initial: ["kept"],
  states: ["kept", "marked", "answering"],
  steps: {
    /** It carries a reaction that takes an id to remove. */
    mark: { from: ["kept"], to: "marked" },
    /**
     * Its owner sends the notice; again when another instance takes over
     * from one that stopped before the notice was sent.
     */
    answer: { from: ["kept", "marked", "answering"], to: "answering" },
  },
});

/** Where a record stands, by what it holds. */
export function waitingRecordState(record: {
  reactionId?: string | undefined;
  answering?: true | undefined;
}): WaitingRecordState {
  if (record.answering) return "answering";
  return record.reactionId === undefined ? "kept" : "marked";
}
