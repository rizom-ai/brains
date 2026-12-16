import { consoleBreakpoints } from "@brains/app-ui-react/breakpoints";
import { useSyncExternalStore } from "react";

const phoneQuery = consoleBreakpoints.phone.replace(/^@media /, "");

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** For controls that change parents at the phone breakpoint, not just style. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );
}
