import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

export type FormServiceState = "starting" | "open" | "closed" | "stopped";

/**
 * Whether a form service takes submissions. It opens once this process has
 * recovered what was in flight, and closes while the daily maintenance,
 * which any process may run, has failed or is overdue. A shutdown that stops
 * a run says nothing about recovery and takes no step.
 */
export const formServiceMachine: StateMachine<
  FormServiceState,
  "open" | "close" | "stop"
> = defineStateMachine({
  name: "form service",
  initial: ["starting"],
  states: ["starting", "open", "closed", "stopped"],
  steps: {
    open: { from: ["starting", "open", "closed"], to: "open" },
    close: { from: ["open", "closed"], to: "closed" },
    stop: { from: ["starting", "open", "closed", "stopped"], to: "stopped" },
  },
});

const MAX_MAINTENANCE_AGE_MS = 26 * 60 * 60 * 1000;

/** How the last maintenance went. Shared across processes: a separate worker
 * runs the daily one the web process's intake depends on. */
export const maintenanceStatusSchema: z.ZodObject<
  { at: z.ZodNumber; failed: z.ZodBoolean },
  z.core.$strict
> = z.strictObject({
  /** When it last succeeded; 0 when it never did. */
  at: z.number().int().nonnegative(),
  failed: z.boolean(),
});
export type MaintenanceStatus = z.output<typeof maintenanceStatusSchema>;

/** Whether the last maintenance succeeded, and not too long ago. */
export function isRecovered(
  status: MaintenanceStatus | null,
  now: number,
): boolean {
  return (
    status !== null &&
    !status.failed &&
    now >= status.at &&
    now - status.at <= MAX_MAINTENANCE_AGE_MS
  );
}
