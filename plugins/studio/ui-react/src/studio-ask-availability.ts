import { useSyncExternalStore } from "react";

/** Whether this brain can answer in Studio (it has chat); App sets it once loaded. */
let canAsk = false;
const listeners = new Set<() => void>();

export function setStudioCanAsk(next: boolean): void {
  if (next === canAsk) return;
  canAsk = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStudioCanAsk(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => canAsk,
    () => false,
  );
}
