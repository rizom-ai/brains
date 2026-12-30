import { describe, expect, it } from "bun:test";
import {
  defineStateMachine,
  machineSource,
  StateStepError,
  type StateMachine,
} from "../src/state-machine";

const door = defineStateMachine({
  name: "door",
  initial: ["open"],
  states: ["open", "closed", "locked"],
  steps: {
    close: { from: ["open"], to: "closed" },
    open: { from: ["closed"], to: "open" },
    lock: { from: ["open", "closed"], to: "locked" },
  },
});

describe("defineStateMachine", () => {
  it("says where a step leads from a state that allows it", () => {
    expect(door.next("open", "close")).toBe("closed");
    expect(door.next("closed", "lock")).toBe("locked");
  });

  it("leads nowhere from a state that does not allow the step", () => {
    expect(door.next("locked", "open")).toBeUndefined();
    expect(door.can("locked", "open")).toBe(false);
    expect(door.can("closed", "open")).toBe(true);
  });

  it("takes a step or throws an error naming the machine, state and step", () => {
    expect(door.take("open", "lock")).toBe("locked");
    expect(() => door.take("locked", "close")).toThrow(StateStepError);
    expect(() => door.take("locked", "close")).toThrow(
      'door cannot "close" while locked',
    );
  });

  it("gives a step's source states, for a conditional write", () => {
    expect(door.steps.lock.from).toEqual(["open", "closed"]);
    expect(door.steps.lock.to).toBe("locked");
  });

  it("knows its own states", () => {
    expect(door.is("open")).toBe(true);
    expect(door.is("ajar")).toBe(false);
    expect(door.is(undefined)).toBe(false);
  });

  it("refuses a state no step reaches", () => {
    expect(() =>
      defineStateMachine({
        name: "door",
        initial: ["open"],
        states: ["open", "closed", "ajar"],
        steps: {
          close: { from: ["open"], to: "closed" },
          shut: { from: ["ajar"], to: "closed" },
        },
      }),
    ).toThrow('door declares "ajar", which no step reaches');
  });

  it("refuses a state declared twice", () => {
    expect(() =>
      defineStateMachine({
        name: "door",
        initial: ["open"],
        states: ["open", "open"],
        steps: {},
      }),
    ).toThrow('door declares "open" more than once');
  });
});

describe("machineSource", () => {
  it("gives a browser script the same answers as the machine it was made from", () => {
    const sent: Pick<
      StateMachine<string, "close" | "open" | "lock">,
      "next" | "can"
    > = new Function(`return ${machineSource(door)};`)();
    for (const state of door.states)
      for (const step of ["close", "open", "lock"] as const) {
        expect(sent.next(state, step)).toBe(door.next(state, step));
        expect(sent.can(state, step)).toBe(door.can(state, step));
      }
  });
});
