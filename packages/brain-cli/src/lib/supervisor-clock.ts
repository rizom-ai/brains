/** Time, as the supervisor uses it; a test passes its own. */
export type SupervisorTimer = ReturnType<typeof setTimeout> | number;

export interface SupervisorClock {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): SupervisorTimer;
  clearTimeout(handle: SupervisorTimer): void;
}
