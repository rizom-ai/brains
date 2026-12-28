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
  formRef: RefObject<HTMLFormElement | null>;
  save: () => void;
}

/** Saves the draft once typing pauses. Returns the version it last tried. */
export function useEditorAutosave(
  props: EditorAutosave,
): RefObject<{ draft: unknown; body: string } | null> {
  const { autosaving, draft, body, formRef, save } = props;
  const lastTried = useRef<{ draft: unknown; body: string } | null>(null);
  useEffect(() => {
    if (!autosaving || !autosaveAllowed() || !shouldAutosave(props)) return;
    // One try per version of the draft: a refused save waits for a change.
    if (lastTried.current?.draft === draft && lastTried.current.body === body)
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
      lastTried.current = { draft, body };
      save();
    }, AUTOSAVE_DELAY_MS);
    return (): void => window.clearTimeout(timer);
  });
  return lastTried;
}
