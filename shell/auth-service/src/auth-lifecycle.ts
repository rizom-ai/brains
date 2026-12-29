import {
  defineStateMachine,
  StateStepError,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { AuthRuntimeServices } from "./auth-runtime-services";

/**
 * Where the auth runtime is, with the services that exist there. While it
 * closes the services stay until the work that uses them has ended.
 */
export type AuthLifecycle =
  | { readonly state: "stopped" }
  | { readonly state: "starting" }
  | { readonly state: "started"; readonly services: AuthRuntimeServices }
  | {
      readonly state: "closing";
      readonly services: AuthRuntimeServices | undefined;
    };

type AuthLifecycleStep = "start" | "ready" | "close" | "stop";

export const authLifecycleMachine: StateMachine<
  AuthLifecycle["state"],
  AuthLifecycleStep
> = defineStateMachine({
  name: "auth runtime",
  initial: ["stopped"],
  states: ["stopped", "starting", "started", "closing"],
  steps: {
    start: { from: ["stopped"], to: "starting" },
    ready: { from: ["starting"], to: "started" },
    /** Asked for, or after a failed call; a stopped one closes again safely. */
    close: { from: ["stopped", "starting", "started"], to: "closing" },
    stop: { from: ["closing"], to: "stopped" },
  },
});

/** The lifecycle after a step, which must lead to the state entered. */
export function enterLifecycle(
  from: AuthLifecycle,
  step: AuthLifecycleStep,
  entered: AuthLifecycle,
): AuthLifecycle {
  if (authLifecycleMachine.take(from.state, step) !== entered.state) {
    throw new StateStepError(authLifecycleMachine.name, from.state, step);
  }
  return entered;
}

export function lifecycleServices(
  lifecycle: AuthLifecycle,
): AuthRuntimeServices | undefined {
  return "services" in lifecycle ? lifecycle.services : undefined;
}
