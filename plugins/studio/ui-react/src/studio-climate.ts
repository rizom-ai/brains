import { useSyncExternalStore } from "react";

/** Light (paper), dark (instrument), or the system's scheme. */
export type ClimateChoice = "paper" | "instrument" | "system";
export type Climate = Exclude<ClimateChoice, "system">;

/**
 * The key every console surface shares (see console-theme's climate
 * script), so a choice made in Studio follows the person to the dashboard.
 */
const CLIMATE_KEY = "console.climate";

export interface ClimateEnvironment {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  root: Pick<Element, "setAttribute">;
  systemDark: () => boolean;
}

function browserEnvironment(): ClimateEnvironment {
  let storage: ClimateEnvironment["storage"] = null;
  try {
    storage = window.localStorage;
  } catch {
    // Blocked storage keeps the choice for this page only.
  }
  return {
    storage,
    root: document.documentElement,
    systemDark: () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  };
}

export function readClimateChoice(
  env: ClimateEnvironment = browserEnvironment(),
): ClimateChoice {
  let stored: string | null = null;
  try {
    stored = env.storage?.getItem(CLIMATE_KEY) ?? null;
  } catch {
    // Unreadable storage: nothing was chosen.
  }
  return stored === "paper" || stored === "instrument" ? stored : "system";
}

export function applyClimateChoice(
  choice: ClimateChoice,
  env: ClimateEnvironment = browserEnvironment(),
): void {
  try {
    if (choice === "system") env.storage?.removeItem(CLIMATE_KEY);
    else env.storage?.setItem(CLIMATE_KEY, choice);
  } catch {
    // The climate still changes for this page.
  }
  const climate: Climate =
    choice === "system" ? (env.systemDark() ? "instrument" : "paper") : choice;
  env.root.setAttribute("data-climate", climate);
  env.root.setAttribute("data-theme", climate === "paper" ? "light" : "dark");
}

/** Calls back whenever the climate changes, until stopped. */
export function onClimateChange(onChange: () => void): () => void {
  // The document's own window: a server render or a bare test has none.
  const Observer = document.defaultView?.MutationObserver;
  if (!Observer) return () => {};
  const observer = new Observer(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-climate"],
  });
  return () => observer.disconnect();
}

/** The choice as made, redrawn whenever the climate changes. */
export function useClimateChoice(): ClimateChoice {
  return useSyncExternalStore(
    onClimateChange,
    () => readClimateChoice(),
    () => "system",
  );
}

/** The climate in effect, light or dark. */
export function useClimate(): Climate {
  return useSyncExternalStore(
    onClimateChange,
    () =>
      document.documentElement.getAttribute("data-climate") === "instrument"
        ? "instrument"
        : "paper",
    () => "paper",
  );
}
