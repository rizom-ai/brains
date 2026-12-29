import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type SupervisedChildState =
  | "starting"
  | "ready"
  /** It missed its ready deadline and was killed. */
  | "late"
  /** It was ready, stopped answering and was killed. */
  | "silent"
  | "closed";

export type SupervisedChildStep =
  "becomeReady" | "missDeadline" | "fallSilent" | "close";

/** One child process. A replacement is another child. */
export const supervisedChildMachine: StateMachine<
  SupervisedChildState,
  SupervisedChildStep
> = defineStateMachine({
  name: "supervised child",
  initial: ["starting"],
  states: ["starting", "ready", "late", "silent", "closed"],
  steps: {
    becomeReady: { from: ["starting"], to: "ready" },
    missDeadline: { from: ["starting"], to: "late" },
    fallSilent: { from: ["ready"], to: "silent" },
    close: { from: ["starting", "ready", "late", "silent"], to: "closed" },
  },
});

/** Whether a child that ended had been ready before it did. */
export function hadBeenReady(state: SupervisedChildState): boolean {
  return state === "ready" || state === "silent";
}

export type SupervisorState =
  | "running"
  /** Web and worker are stopping, to start again with other models. */
  | "restarting-models"
  /** Every child is stopping, for good. */
  | "draining"
  | "settled";

export type SupervisorStep = "restartModels" | "resume" | "drain" | "settle";

export const supervisorMachine: StateMachine<SupervisorState, SupervisorStep> =
  defineStateMachine({
    name: "process supervisor",
    initial: ["running"],
    states: ["running", "restarting-models", "draining", "settled"],
    steps: {
      restartModels: { from: ["running"], to: "restarting-models" },
      resume: { from: ["restarting-models"], to: "running" },
      /** A second signal passes on to children that are already stopping. */
      drain: {
        from: ["running", "restarting-models", "draining"],
        to: "draining",
      },
      settle: { from: ["draining"], to: "settled" },
    },
  });

export type DevicesSupervisorState = "idle" | "up" | "waiting" | "stopping";

export type DevicesSupervisorStep = "start" | "exit" | "stop";

/** The supervision of the Matrix devices' process, across its restarts. */
export const devicesSupervisorMachine: StateMachine<
  DevicesSupervisorState,
  DevicesSupervisorStep
> = defineStateMachine({
  name: "Matrix devices supervisor",
  initial: ["idle"],
  states: ["idle", "up", "waiting", "stopping"],
  steps: {
    start: { from: ["idle", "waiting"], to: "up" },
    /** The process ended; the next one starts after a wait. */
    exit: { from: ["up"], to: "waiting" },
    stop: { from: ["idle", "up", "waiting", "stopping"], to: "stopping" },
  },
});
