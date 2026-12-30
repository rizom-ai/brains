import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * The state of one thing that is waited for: something a person asked for, or
 * something read. What it ends with is a line of text unless the caller
 * chooses otherwise, such as what was read.
 */
export type ActionState<Done = string, Failed = Done> =
  | { readonly kind: "resting" }
  | {
      readonly kind: "running";
      /** Which of the things this action can do is being done. */
      readonly what?: string | undefined;
      readonly said?: Done | Failed | undefined;
    }
  | { readonly kind: "done"; readonly said: Done }
  | { readonly kind: "failed"; readonly said: Failed };

export const actionMachine: StateMachine<
  ActionState["kind"],
  "run" | "say" | "finish" | "fail" | "rest"
> = defineStateMachine({
  name: "action",
  initial: ["resting"],
  states: ["resting", "running", "done", "failed"],
  steps: {
    run: { from: ["resting", "done", "failed"], to: "running" },
    /** How far it is, while it runs. */
    say: { from: ["running"], to: "running" },
    finish: { from: ["running"], to: "done" },
    fail: { from: ["running"], to: "failed" },
    /** Done with nothing to say, given up, or its last word taken away. */
    rest: { from: ["running", "done", "failed"], to: "resting" },
  },
});

/** How the work ended; nothing when there is nothing to say about it. */
export type ActionEnd<Done, Failed = Done> =
  { done: Done } | { failed: Failed } | undefined;

/** What the work can ask and say while it runs. */
export interface ActionRun<Said> {
  /**
   * Whether this is still what the person waits for: not once the component
   * is gone or `forget` was called. Ask before doing anything after a wait.
   */
  readonly current: () => boolean;
  readonly say: (said: Said) => void;
}

export interface ActionOptions<Done, Failed = Done> {
  /** What to say when the work throws. */
  readonly failed: Failed | ((cause: unknown) => Failed);
  readonly what?: string | undefined;
  /** What to say from the start. */
  readonly saying?: Done | Failed | undefined;
}

export interface Action<Done = string, Failed = Done> {
  readonly state: ActionState<Done, Failed>;
  readonly running: boolean;
  /** The last thing it said, whether running, done or failed. */
  readonly said: Done | Failed | undefined;
  /** Why it failed, while that is its state. */
  readonly failure: Failed | undefined;
  /**
   * Do the work, unless some is still running. Answers whether it was done:
   * false when it failed, was forgotten, or did not start.
   */
  readonly run: (
    work: (
      run: ActionRun<Done | Failed>,
    ) => Promise<ActionEnd<Done, Failed> | void>,
    options: ActionOptions<Done, Failed>,
  ) => Promise<boolean>;
  /** Take its last word away. Work that is running keeps running. */
  readonly clear: () => void;
  /** Back to rest. Work that is running goes on, but no longer reports. */
  readonly forget: () => void;
}

const RESTING = { kind: "resting" } as const;

/**
 * One action's state, declared in `actionMachine`: whether it runs, and how
 * the last run ended. A second press while it runs starts nothing.
 */
export function useAction<Done = string, Failed = Done>(): Action<
  Done,
  Failed
> {
  const [state, show] = useState<ActionState<Done, Failed>>(RESTING);
  // Known before the component renders again, so two presses in one moment
  // are told apart.
  const now = useRef<ActionState<Done, Failed>>(RESTING);
  const move = useCallback(
    (
      step: Parameters<typeof actionMachine.next>[1],
      next: ActionState<Done, Failed>,
    ): boolean => {
      now.current = stepped(actionMachine, now.current, step, next);
      show(now.current);
      return now.current === next;
    },
    [],
  );
  /** The run that may report; none once it is forgotten or over. */
  const reporting = useRef<object | undefined>(undefined);
  const clear = useCallback((): void => {
    if (now.current.kind !== "running") move("rest", RESTING);
  }, [move]);
  const forget = useCallback((): void => {
    reporting.current = undefined;
    move("rest", RESTING);
  }, [move]);
  useEffect(
    () => (): void => {
      reporting.current = undefined;
      now.current = RESTING;
    },
    [],
  );

  const run = useCallback<Action<Done, Failed>["run"]>(
    async (work, { failed, what, saying }) => {
      if (!move("run", { kind: "running", what, said: saying })) return false;
      const own = {};
      reporting.current = own;
      const current = (): boolean => reporting.current === own;
      const say = (said: Done | Failed): void => {
        if (current()) move("say", { kind: "running", what, said });
      };
      const end = await work({ current, say }).then(
        (ended): ActionEnd<Done, Failed> => ended ?? undefined,
        (cause: unknown) => ({
          failed: isReason(failed) ? failed(cause) : failed,
        }),
      );
      if (!current()) return false;
      reporting.current = undefined;
      if (end && "failed" in end) {
        move("fail", { kind: "failed", said: end.failed });
        return false;
      }
      if (end) move("finish", { kind: "done", said: end.done });
      else move("rest", RESTING);
      return true;
    },
    [move],
  );

  return useMemo(
    () => ({
      state,
      running: state.kind === "running",
      said: state.kind === "resting" ? undefined : state.said,
      failure: state.kind === "failed" ? state.said : undefined,
      run,
      clear,
      forget,
    }),
    [state, run, clear, forget],
  );
}

function isReason<Failed>(
  failed: Failed | ((cause: unknown) => Failed),
): failed is (cause: unknown) => Failed {
  return typeof failed === "function";
}
