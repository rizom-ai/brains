import { useEffect, useRef } from "react";
import type { EditorWorkflowState } from "./editor-workflow";
import { forgetUnscopedRecent, noteRecentEntry } from "./recent-entries";

// What is opened is remembered in this browser, for the palette's Recent.
export function useRecentEntries(editor: EditorWorkflowState): void {
  useEffect(forgetUnscopedRecent, []);
  const notedEntry = useRef<string | null>(null);
  useEffect(() => {
    if (editor.mode.kind !== "edit") return;
    const { entity } = editor.mode;
    const key = `${entity.entityType}:${entity.id}`;
    if (notedEntry.current === key) return;
    notedEntry.current = key;
    noteRecentEntry(entity);
  }, [editor.mode]);
}
