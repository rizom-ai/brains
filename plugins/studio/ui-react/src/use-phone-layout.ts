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
const tabletQuery = consoleBreakpoints.tablet.replace(/^@media /, "");
const subscribeTablet = subscribeTo(tabletQuery);

/** A narrow Studio workspace shows its list or its detail, not both. */
export function useTabletLayout(): boolean {
  return useSyncExternalStore(
    subscribeTablet,
    () => window.matchMedia(tabletQuery).matches,
    () => false,
  );
}

const subscribe = subscribeTo(phoneQuery);
const subscribeRotated = subscribeTo(rotatedQuery);

// Include small phones turned sideways (e.g. 568 × 320), but leave room for
// the search field beside its controls, even in a very narrow split window.
const sidewaysQuery = `${consoleBreakpoints.short.replace(/^@media /, "")} and (orientation: landscape) and (not ${consoleBreakpoints.smallPhone.replace(/^@media /, "")})`;
const subscribeSideways = subscribeTo(sidewaysQuery);

export function useShortLandscape(): boolean {
  return useSyncExternalStore(
    subscribeSideways,
    () => window.matchMedia(sidewaysQuery).matches,
    () => false,
  );
}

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
