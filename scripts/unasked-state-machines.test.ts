import { describe, expect, test } from "bun:test";
import {
  declaredMachines,
  NEED_NOT_BE_ASKED,
  productionSources,
  unaskedMachines,
} from "./unasked-state-machines";

const IMPORTED = 'import { doorMachine } from "./door-machine";\n';
const DECLARED = {
  file: "door-machine.ts",
  source: `
    /** doorMachine.take(state, "open") is how a door opens. */
    export const doorMachine: StateMachine<"open" | "shut", "open" | "shut"> =
      defineStateMachine({ name: "door", initial: ["shut"] });
  `,
};

function unaskedBeside(source: string): string[] {
  return unaskedMachines([DECLARED, { file: "door.ts", source }]);
}

describe("state machines no code asks", () => {
  test.each([
    ["an import", IMPORTED],
    ["a comment", `${IMPORTED}// doorMachine.next(state, step) says so`],
    ["an export", 'export { doorMachine } from "./door-machine";'],
    ["its type", `${IMPORTED}type Doors = typeof doorMachine;`],
    ["its states", `${IMPORTED}const state = z.enum(doorMachine.states);`],
    ["something else of its name", "const doorMachine = 1; go(doorMachine);"],
  ])("names one that has only %s beside it", (_what, source) => {
    expect(unaskedBeside(source)).toEqual(["doorMachine"]);
  });

  test.each([
    ["a step is taken", 'const next = doorMachine.take(state, "open");'],
    ["a step's condition is read", "where(doorMachine.steps.open.from);"],
    ["it is handed on", 'stepped(doorMachine, now, "open", next);'],
  ])("passes one where %s", (_what, source) => {
    expect(unaskedBeside(`${IMPORTED}${source}`)).toEqual([]);
  });

  test("passes one asked where it is declared", () => {
    const source = `${DECLARED.source} doorMachine.can(state, "open");`;
    expect(unaskedMachines([{ ...DECLARED, source }])).toEqual([]);
  });
});

test("every machine of the repository is asked, or need not be", async () => {
  const files = await productionSources(`${import.meta.dir}/..`);
  const calls = files.flatMap(
    ({ source }) => source.match(/=\s*defineStateMachine\s*[<(]/g) ?? [],
  );

  // None is declared in a way this check cannot read.
  expect(declaredMachines(files)).toHaveLength(calls.length);
  expect(calls.length).toBeGreaterThan(100);
  expect(unaskedMachines(files).sort()).toEqual(
    Object.keys(NEED_NOT_BE_ASKED).sort(),
  );
});
