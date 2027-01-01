import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type Dispatch } from "react";
import type { EntryNews } from "../../src/change-contract";
import type { EntityDetail, StudioApi, StudioWorkspaceInfo } from "./api";
import { createEditorDocument } from "./editor-document";
import {
  hasUnsavedEditorChanges,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import { refreshSoon, studioKeys } from "./queries";

type Page = Pick<StudioWorkspaceInfo, "id" | "entityTypes">;

/** Between two answers, so a burst of changes is read again once. */
const PAUSE_MS = 250;
/** After an answer that failed. */
const RETRY_MS = 5000;

/** Reads again what a change may have made old, on whatever page shows it. */
export async function readAgain(
  client: QueryClient,
  {
    changes,
    missed,
    recheck,
  }: Pick<EntryNews, "changes" | "missed" | "recheck">,
  pages: readonly Page[],
): Promise<void> {
  if (!missed && !recheck && changes.length === 0) return;
  // Group names, counts and members all derive from readable entries. Cancel
  // even first reads: invalidation alone can reuse their stale response.
  const groupings = { queryKey: ["studio", "groupings"] };
  await client.cancelQueries(groupings);
  client.removeQueries({ ...groupings, type: "inactive" });
  if (missed) return client.invalidateQueries({ queryKey: studioKeys.all() });
  const types = new Set(changes.map(({ entityType }) => entityType));
  await Promise.all([
    client.invalidateQueries(groupings),
    ...changes.map(({ entityType, entityId }) =>
      client.invalidateQueries({
        queryKey: studioKeys.entity(entityType, entityId),
      }),
    ),
    // Refresh a reusable layout on the next open, not under a live draft.
    ...(types.has("note")
      ? [
          client.invalidateQueries({
            queryKey: studioKeys.schema("note"),
            refetchType: "none",
          }),
        ]
      : []),
    ...(recheck
      ? [
          refreshSoon(client, studioKeys.entityLists()),
          // A private change carries no id. Reauthorise only mounted details.
          client.refetchQueries({
            queryKey: ["studio", "entity"],
            type: "active",
          }),
        ]
      : [...types].map((type) =>
          refreshSoon(client, studioKeys.entities(type)),
        )),
    // A page says which kinds of entry it shows; none of them is named here.
    ...pages
      .filter((page) => page.entityTypes.some((type) => types.has(type)))
      .map(({ id }) => refreshSoon(client, studioKeys.workspaceScope(id))),
    refreshSoon(client, studioKeys.navigation()),
  ]);
}

/**
 * Keeps what is on screen as the brain has it, whoever changed it: this
 * person, someone else, or the brain itself. It rests while the tab is hidden
 * and catches up when it is looked at again.
 */
export function useLiveStudio(
  api: Pick<StudioApi, "waitForChanges">,
  pages: readonly Page[],
): void {
  const client = useQueryClient();
  const shown = useRef(pages);
  shown.current = pages;
  useEffect(() => {
    let seen: string | undefined;
    let round: AbortController | undefined;
    let next: ReturnType<typeof setTimeout> | undefined;
    const start = (): void => {
      const { signal } = (round = new AbortController());
      const again = (ms: number): void => {
        if (!signal.aborted) next = setTimeout(start, ms);
      };
      api.waitForChanges(seen, signal).then(
        (news) => {
          if (signal.aborted) return;
          seen = news.seen;
          if (news.recheck || news.missed)
            window.dispatchEvent(new Event("studio:recheck-access"));
          void readAgain(client, news, shown.current);
          again(PAUSE_MS);
        },
        () => again(RETRY_MS),
      );
    };
    const stop = (): void => {
      round?.abort();
      clearTimeout(next);
    };
    const look = (): void => {
      stop();
      if (document.visibilityState === "visible") start();
    };
    look();
    document.addEventListener("visibilitychange", look);
    return (): void => {
      stop();
      document.removeEventListener("visibilitychange", look);
    };
  }, [api, client]);
}

/** Whether the editor may show `stored` in place of what it opened. */
export function takesNewer(
  editor: EditorWorkflowState,
  stored: EntityDetail | undefined,
): stored is EntityDetail {
  return (
    stored !== undefined &&
    editor.mode.kind === "edit" &&
    editor.mode.entity.id === stored.id &&
    editor.mode.entity.entityType === stored.entityType &&
    editor.mode.entity.contentHash !== stored.contentHash &&
    // Unsaved words are never replaced; saving them shows what changed.
    (editor.save.kind === "idle" ||
      editor.save.kind === "saved" ||
      editor.save.kind === "unread") &&
    !hasUnsavedEditorChanges(editor)
  );
}

/** Shows the open entry as it is now, once someone or something else changed it. */
export function useLiveEntry(
  editor: EditorWorkflowState,
  stored: EntityDetail | undefined,
  dispatch: Dispatch<EditorWorkflowAction>,
): void {
  // A live read may finish while the writer is typing. Reconsider it on
  // Undo to the same base, not after an explicit replacement or a new open.
  const dirty = hasUnsavedEditorChanges(editor);
  const base = editor.mode.kind === "edit" ? editor.mode.entity : null;
  const lastRead = useRef<EntityDetail | undefined>(undefined);
  const deferred = useRef<EntityDetail | null>(null);
  useEffect(() => {
    if (stored !== lastRead.current) {
      lastRead.current = stored;
      deferred.current = dirty ? base : null;
    } else if (!deferred.current || deferred.current !== base) return;
    if (!dirty) deferred.current = null;
    if (!dirty && takesNewer(editor, stored))
      dispatch({
        type: "documentOpened",
        document: createEditorDocument(stored),
        ifUnchanged: editor,
      });
  }, [dirty, base, stored, dispatch]);
}
