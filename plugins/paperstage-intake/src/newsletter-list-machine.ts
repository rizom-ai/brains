import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Where an address stands with the newsletter's list. */
export type ListState =
  "pending" | "adding" | "added" | "declined" | "remove-pending" | "removed";

/**
 * An address on its way onto the newsletter's list, or off it. A change to
 * the list is a message to another service, so its answer can come after the
 * person chose again: an address being added is taken off when they declined
 * meanwhile, and one being taken off is added again when they came back.
 */
export const listMachine: StateMachine<
  ListState,
  | "accept"
  | "decline"
  | "leave"
  | "send"
  | "unsent"
  | "added"
  | "removed"
  | "addedAfterAll"
  | "removedAfterAll"
> = defineStateMachine({
  name: "newsletter list",
  initial: ["pending", "declined"],
  states: [
    "pending",
    "adding",
    "added",
    "declined",
    "remove-pending",
    "removed",
  ],
  steps: {
    accept: { from: ["declined", "remove-pending", "removed"], to: "pending" },
    /** Nothing was sent for it yet, so there is nothing to undo. */
    decline: { from: ["pending"], to: "declined" },
    leave: { from: ["adding", "added"], to: "remove-pending" },
    send: { from: ["pending", "adding"], to: "adding" },
    /** This brain has no list: the address waits for one. */
    unsent: { from: ["adding"], to: "pending" },
    added: { from: ["adding"], to: "added" },
    removed: { from: ["remove-pending"], to: "removed" },
    /** The addition went through after the person declined. */
    addedAfterAll: {
      from: ["declined", "remove-pending", "removed"],
      to: "remove-pending",
    },
    /** The removal went through after the person came back. */
    removedAfterAll: { from: ["adding", "added"], to: "pending" },
  },
});

/** Where an address stands once its owner said yes or no to the news. */
export function listAfterChoice(
  current: ListState | undefined,
  news: boolean,
): ListState {
  if (current === undefined) return news ? "pending" : "declined";
  return news
    ? (listMachine.next(current, "accept") ?? current)
    : (listMachine.next(current, "decline") ??
        listMachine.next(current, "leave") ??
        current);
}
