import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * How far a device's store and its account are in agreeing on a mark.
 * - `unmarked`: a new store; the account has no mark of it yet.
 * - `offered`: the store wrote a mark down that the account may have by now.
 * - `agreed`: both have the same mark.
 * - `outdated`: the account agreed on a later mark with this device than the
 *   store knows, so the store is a copy from before that, or a new one.
 * - `in-doubt`: the account does not say which store it agreed with.
 */
export type StoreMarkState =
  "unmarked" | "offered" | "agreed" | "outdated" | "in-doubt";

/** An offer is settled before the next one: the account may have taken it. */
export const storeMarkMachine: StateMachine<
  StoreMarkState,
  "offer" | "agree" | "outdate" | "doubt"
> = defineStateMachine({
  name: "device store mark",
  initial: ["unmarked"],
  states: ["unmarked", "offered", "agreed", "outdated", "in-doubt"],
  steps: {
    offer: { from: ["unmarked", "agreed"], to: "offered" },
    agree: { from: ["offered"], to: "agreed" },
    outdate: { from: ["unmarked", "agreed"], to: "outdated" },
    doubt: { from: ["offered", "agreed"], to: "in-doubt" },
  },
});
