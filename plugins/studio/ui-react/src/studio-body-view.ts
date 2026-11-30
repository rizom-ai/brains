import type { BodyMode } from "./body-editor";

/**
 * Which way this person reads an entry: as writing (live preview) or as its
 * Markdown. Kept in this browser, so someone who prefers Markdown keeps it.
 */
const BODY_VIEW_KEY = "studio.editor.view";

type ViewStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): ViewStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readPreferredBodyMode(
  storage: ViewStorage | null = browserStorage(),
): BodyMode {
  try {
    return storage?.getItem(BODY_VIEW_KEY) === "markdown"
      ? "markdown"
      : "write";
  } catch {
    return "write";
  }
}

export function writePreferredBodyMode(
  mode: BodyMode,
  storage: ViewStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(BODY_VIEW_KEY, mode);
  } catch {
    // The choice still holds for this page.
  }
}
