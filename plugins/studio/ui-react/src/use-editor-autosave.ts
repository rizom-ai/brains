import { useEffect, useRef, type RefObject } from "react";
import {
  AUTOSAVE_DELAY_MS,
  autosaveAllowed,
  shouldAutosave,
  type AutosaveFacts,
} from "./editor-autosave";
import type { EditorWorkflowState } from "./editor-workflow";

export interface EditorAutosave extends AutosaveFacts {
  autosaving: boolean;
  draft: EditorWorkflowState["draft"];
  body: string;
  versions: EditorWorkflowState["versions"];
  formRef: RefObject<HTMLFormElement | null>;
  save: () => void;
}

/** The texts of one try to save. */
export type TriedDraft = Pick<EditorWorkflowState, "draft" | "body"> & {
  versions: EditorWorkflowState["versions"];
};

/** Saves the draft once typing pauses. Returns the version it last tried. */
export function useEditorAutosave(
  props: EditorAutosave,
): RefObject<TriedDraft | null> {
  const { autosaving, draft, body, versions, formRef, save, saveKind } = props;
  const lastTried = useRef<TriedDraft | null>(null);
  const wasUnread = useRef(false);
  useEffect(() => {
    // A save of an entry not read back only reads it: once that is done,
    // what it was asked to save still has to be.
    if (wasUnread.current && saveKind !== "unread") lastTried.current = null;
    wasUnread.current = saveKind === "unread";
    if (!autosaving || !autosaveAllowed() || !shouldAutosave(props)) return;
    // One try per version of the draft: a refused save waits for a change.
    if (
      lastTried.current?.draft === draft &&
      lastTried.current.body === body &&
      lastTried.current.versions === versions
    )
      return;
    const timer = window.setTimeout(() => {
      // A field the browser would refuse waits for ⌘S, which says why.
      const form = formRef.current;
      const valid =
        form !== null &&
        Array.from(form.elements).every(
          (element) =>
            !(
              element instanceof HTMLInputElement ||
              element instanceof HTMLTextAreaElement ||
              element instanceof HTMLSelectElement
            ) || element.validity.valid,
        );
      if (!valid) return;
      lastTried.current = { draft, body, versions };
      save();
    }, AUTOSAVE_DELAY_MS);
    return (): void => window.clearTimeout(timer);
  });
  return lastTried;
}
