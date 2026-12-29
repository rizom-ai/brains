import { describe, expect, it } from "bun:test";
import { savesAsYouType, shouldAutosave } from "./editor-autosave";

const draft = {
  modeKind: "edit",
  publicationState: "draft",
  canEdit: true,
  hasUnsavedChanges: true,
  saveBlocked: false,
  saveKind: "idle",
} as const;

describe("drafts that save as you type", () => {
  it("is a draft open for editing, and nothing else", () => {
    expect(savesAsYouType(draft)).toBe(true);
    // A published entry changes on the site only through Publish.
    expect(savesAsYouType({ ...draft, publicationState: "published" })).toBe(
      false,
    );
    // A type with no publication (settings, system entries) saves by hand.
    expect(savesAsYouType({ ...draft, publicationState: null })).toBe(false);
    expect(savesAsYouType({ ...draft, modeKind: "create" })).toBe(false);
    expect(savesAsYouType({ ...draft, canEdit: false })).toBe(false);
  });

  it("saves a changed draft that can be saved, unless a save is under way or refused", () => {
    expect(shouldAutosave(draft)).toBe(true);
    expect(shouldAutosave({ ...draft, hasUnsavedChanges: false })).toBe(false);
    expect(shouldAutosave({ ...draft, saveBlocked: true })).toBe(false);
    expect(shouldAutosave({ ...draft, saveKind: "saving" })).toBe(false);
    // A conflict waits for the person to settle it.
    expect(shouldAutosave({ ...draft, saveKind: "conflict" })).toBe(false);
    // After a refused save, the next change tries again.
    expect(shouldAutosave({ ...draft, saveKind: "error" })).toBe(true);
  });
});
