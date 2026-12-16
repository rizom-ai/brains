import { consoleBreakpoints } from "@brains/app-ui-react/breakpoints";
import { useSyncExternalStore } from "react";

const phoneQuery = consoleBreakpoints.phone.replace(/^@media /, "");

const rotatedQuery = `${phoneQuery}, ${consoleBreakpoints.shortLandscape.replace(/^@media /, "")} and ${consoleBreakpoints.coarsePointer.replace(/^@media /, "")}`;

function subscribeTo(query: string) {
  return (onChange: () => void): (() => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  };
}
const subscribe = subscribeTo(phoneQuery);
const subscribeRotated = subscribeTo(rotatedQuery);

/** For controls that change parents at the phone breakpoint, not just style. */
export function usePhoneLayout(includeTouchLandscape = false): boolean {
  return useSyncExternalStore(
    includeTouchLandscape ? subscribeRotated : subscribe,
    () =>
      window.matchMedia(includeTouchLandscape ? rotatedQuery : phoneQuery)
        .matches,
    () => false,
  );
}
