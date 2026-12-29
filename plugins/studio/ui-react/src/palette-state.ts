import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { StudioPalette } from "../../src/palette-contract";
import type { PaletteScope } from "./palette-model";
import { stepped } from "./stepped";

export type PaletteSearch =
  | { kind: "closed" }
  | { kind: "searching" }
  | { kind: "found"; result: StudioPalette }
  | { kind: "failed" };

/** The palette while it is open: what was typed is always being looked up. */
export const paletteSearchMachine: StateMachine<
  PaletteSearch["kind"],
  "open" | "ask" | "find" | "fail" | "close"
> = defineStateMachine({
  name: "palette search",
  initial: ["closed"],
  states: ["closed", "searching", "found", "failed"],
  steps: {
    open: {
      from: ["closed", "searching", "found", "failed"],
      to: "searching",
    },
    ask: { from: ["searching", "found", "failed"], to: "searching" },
    find: { from: ["searching"], to: "found" },
    fail: { from: ["searching"], to: "failed" },
    close: { from: ["searching", "found", "failed"], to: "closed" },
  },
});

export type PaletteRun =
  | { kind: "resting" }
  /** opening: the palette it was chosen in, the only one it closes. */
  | { kind: "running"; opening: number }
  | { kind: "failed"; message: string };

/** A page's action, run before the palette closes. One runs at a time, also
 * across a palette closed and opened again. */
export const paletteRunMachine: StateMachine<
  PaletteRun["kind"],
  "start" | "finish" | "fail" | "forget"
> = defineStateMachine({
  name: "palette action",
  initial: ["resting"],
  states: ["resting", "running", "failed"],
  steps: {
    start: { from: ["resting", "failed"], to: "running" },
    finish: { from: ["running"], to: "resting" },
    fail: { from: ["running"], to: "failed" },
    /** Typing on answers a failure. */
    forget: { from: ["failed"], to: "resting" },
  },
});

export interface PaletteState {
  search: PaletteSearch;
  run: PaletteRun;
  /** Counts how often it was opened, to tell one opening from the next. */
  opening: number;
  /** Counts the questions asked, so the same words can be asked again. */
  asked: number;
  query: string;
  filter: PaletteScope;
  /** Looks up what an answer did not cite, among saved entries only. */
  related: boolean;
  activeId: string | null;
  /** Enter was pressed before the answer came: open its first page or entry. */
  openWhenReady: boolean;
}

export type PaletteAction =
  | { type: "toggled" }
  /** question: words to look up among saved entries. */
  | { type: "opened"; question: string | null }
  | { type: "closed" }
  | { type: "typed"; query: string }
  | { type: "retried" }
  | { type: "found"; result: StudioPalette }
  | { type: "searchFailed" }
  | { type: "selected"; id: string | null }
  | { type: "scopeChanged"; filter: PaletteScope }
  | { type: "openWhenReady" }
  | { type: "readyTaken" }
  | { type: "runStarted" }
  | { type: "runFinished" }
  | { type: "runFailed"; message: string };

export const initialPaletteState: PaletteState = {
  search: { kind: "closed" },
  run: { kind: "resting" },
  opening: 0,
  asked: 0,
  query: "",
  filter: "All",
  related: false,
  activeId: null,
  openWhenReady: false,
};

/** The palette with its action moved on. */
function withRun(
  state: PaletteState,
  step: Parameters<typeof paletteRunMachine.next>[1],
  run: PaletteRun,
): PaletteState {
  return { ...state, run: stepped(paletteRunMachine, state.run, step, run) };
}

/** The palette asking for `query`, with nothing left of the last answer. */
function asking(
  state: PaletteState,
  step: "open" | "ask",
  query: string,
): PaletteState {
  return {
    ...state,
    search: stepped(paletteSearchMachine, state.search, step, {
      kind: "searching",
    }),
    run: stepped(paletteRunMachine, state.run, "forget", { kind: "resting" }),
    asked: state.asked + 1,
    query,
    activeId: null,
    openWhenReady: false,
  };
}

function closed(state: PaletteState): PaletteState {
  return {
    ...initialPaletteState,
    search: stepped(paletteSearchMachine, state.search, "close", {
      kind: "closed",
    }),
    run: stepped(paletteRunMachine, state.run, "forget", { kind: "resting" }),
    opening: state.opening,
    asked: state.asked,
  };
}

export function paletteReducer(
  state: PaletteState,
  action: PaletteAction,
): PaletteState {
  switch (action.type) {
    case "toggled":
      return state.search.kind === "closed"
        ? paletteReducer(state, { type: "opened", question: null })
        : closed(state);
    case "opened":
      return {
        ...asking(state, "open", action.question ?? ""),
        opening: state.opening + 1,
        related: action.question !== null,
      };
    case "closed":
      return closed(state);
    case "typed":
      return asking(state, "ask", action.query);
    case "retried":
      return {
        ...asking(state, "ask", state.query),
        run: state.run,
      };
    case "found":
      return {
        ...state,
        search: stepped(paletteSearchMachine, state.search, "find", {
          kind: "found",
          result: action.result,
        }),
      };
    case "searchFailed":
      return {
        ...state,
        search: stepped(paletteSearchMachine, state.search, "fail", {
          kind: "failed",
        }),
      };
    case "selected":
      return { ...state, activeId: action.id, openWhenReady: false };
    case "scopeChanged":
      return {
        ...state,
        filter: action.filter,
        activeId: null,
        openWhenReady: false,
      };
    case "openWhenReady":
      return { ...state, openWhenReady: true };
    case "readyTaken":
      return { ...state, openWhenReady: false };
    case "runStarted":
      return withRun(state, "start", {
        kind: "running",
        opening: state.opening,
      });
    case "runFinished": {
      if (state.run.kind !== "running") return state;
      const next = withRun(state, "finish", { kind: "resting" });
      return state.run.opening === state.opening ? closed(next) : next;
    }
    case "runFailed":
      return withRun(state, "fail", {
        kind: "failed",
        message: action.message,
      });
  }
}
