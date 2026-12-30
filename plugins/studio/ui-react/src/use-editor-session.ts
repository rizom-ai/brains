import { useState } from "react";
import { editorDocumentKey, type EditorWorkflowState } from "./editor-workflow";

/**
 * A key for the open document's editor. A new entry keeps it when it is
 * first saved: the cursor, the undo steps and images still uploading go on
 * in the entry it became. Every other document has its own.
 */
export function useEditorSession(
  entityType: string,
  editor: EditorWorkflowState,
): string {
  const { mode, save } = editor;
  const document = editorDocumentKey(entityType, mode);
  const becomes =
    mode.kind === "create" &&
    (save.kind === "reading" || save.kind === "unread")
      ? `${entityType}:${save.entityId}`
      : null;
  const [held, setHeld] = useState({ session: 0, document, becomes });
  if (held.document === document && held.becomes === becomes)
    return String(held.session);
  const same = held.document === document || held.becomes === document;
  const next = { session: held.session + (same ? 0 : 1), document, becomes };
  setHeld(next);
  return String(next.session);
}
