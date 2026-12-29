import { useSyncExternalStore } from "react";

type InstallOffer = Event & { prompt(): Promise<unknown> };
let pending: InstallOffer | undefined;
const listeners = new Set<() => void>();

function setOffer(offer: InstallOffer | undefined): void {
  pending = offer;
  for (const listener of listeners) listener();
}

function isOffer(event: Event): event is InstallOffer {
  return "prompt" in event && typeof event.prompt === "function";
}

/** The icon signals a reminder since the last visit, not unread items. */
export async function clearStudioBadge(): Promise<void> {
  try {
    if (typeof navigator.clearAppBadge === "function")
      await navigator.clearAppBadge();
  } catch {
    // Some browsers expose the API but refuse it outside an installed app.
  }
}

/** Account loads lazily, usually long after the browser offers installation. */
export function listenForStudioInstall(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    if (!isOffer(event)) return;
    event.preventDefault();
    setOffer(event);
  });
  window.addEventListener("appinstalled", () => setOffer(undefined));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStudioInstall(): "ios" | (() => void) | undefined {
  const offer = useSyncExternalStore(
    subscribe,
    () => pending,
    () => undefined,
  );
  if (
    typeof window === "undefined" ||
    window.matchMedia("(display-mode: standalone)").matches
  )
    return;
  const browser = window.navigator;
  if ("standalone" in browser) return browser.standalone ? undefined : "ios";
  if (!offer) return;
  return () => {
    if (pending !== offer) return;
    setOffer(undefined);
    void offer
      .prompt()
      .catch((error: unknown) =>
        console.warn("Studio installation unavailable", error),
      );
  };
}
