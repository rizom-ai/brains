import { useEffect } from "react";
import type { GuestGate } from "./use-guest-gate";

/** Runs `work` after `milliseconds`; returns how to call it off. */
export type GuestSchedule = (
  work: () => void,
  milliseconds: number,
) => () => void;

const timer: GuestSchedule = (work, milliseconds) => {
  const handle = setTimeout(work, milliseconds);
  return (): void => clearTimeout(handle);
};

export interface GuestBoxReopenInput {
  gate: GuestGate;
  /** Only the box reopens by itself; the full page keeps its own controls. */
  enabled: boolean;
  /** Called as the wait ends, before the box says it can be asked again. */
  onReopen: () => void;
  schedule?: GuestSchedule;
}

/**
 * Reopens the box when a refusal that ends by itself has ended.
 *
 * The brain said when: a running answer's deadline, or a rolling window
 * reopening. Nothing is sent when the time comes; the visitor is told they
 * can ask again, and asks if they still want to.
 */
export function useGuestBoxReopen(input: GuestBoxReopenInput): void {
  const { gate, enabled, onReopen, schedule = timer } = input;
  const { boxState, boxReopensAt, setBoxState, setBoxReopensAt } = gate;

  useEffect(() => {
    if (!enabled || boxState !== "paused" || boxReopensAt === undefined) return;
    return schedule(
      (): void => {
        onReopen();
        setBoxReopensAt(undefined);
        setBoxState("reopened");
      },
      Math.max(0, boxReopensAt - Date.now()),
    );
    // The wait is set once per refusal; a new callback identity is no new wait.
  }, [enabled, boxState, boxReopensAt]);
}
