import { saveUnderWay, type SaveKind } from "./editor-save-machine";

/** How long after the last change a draft saves itself. */
export const AUTOSAVE_DELAY_MS = 1500;

export interface AutosaveFacts {
  modeKind: "browse" | "edit" | "create";
  publicationState: "draft" | "published" | null;
  canEdit: boolean;
  hasUnsavedChanges: boolean;
  saveBlocked: boolean;
  saveKind: SaveKind;
}

/**
 * Whether this entry saves as it is typed: a draft, open for editing. A
 * published entry changes on the site only through Publish, and a type
 * without publication (settings, system entries) is saved by hand.
 */
export function savesAsYouType(
  facts: Pick<AutosaveFacts, "modeKind" | "publicationState" | "canEdit">,
): boolean {
  return (
    facts.modeKind === "edit" &&
    facts.canEdit &&
    facts.publicationState === "draft"
  );
}

/**
 * Whether to save the draft now: it has changes that can be saved, no save
 * is under way, and no conflict waits for the person to settle it. After a
 * refused save, the next change tries again.
 */
export function shouldAutosave(facts: AutosaveFacts): boolean {
  return (
    savesAsYouType(facts) &&
    facts.hasUnsavedChanges &&
    !facts.saveBlocked &&
    !saveUnderWay(facts.saveKind) &&
    facts.saveKind !== "conflict"
  );
}

/**
 * Saving as you type is on unless the page says otherwise
 * (`data-studio-autosave="off"`), as the visual harness does to keep its
 * saves where it makes them.
 */
export function autosaveAllowed(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document
      .querySelector("[data-studio-root]")
      ?.getAttribute("data-studio-autosave") !== "off"
  );
}
