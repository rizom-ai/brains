import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldDescriptor } from "./api";
import {
  draftKey,
  forgetDraft,
  keepDraft,
  recoverDraft,
  type StoredDraft,
} from "./draft-store";
import { saveUnderWay } from "./editor-save-machine";
import {
  editorDocumentKey,
  versionChanged,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";

export interface DraftRecovery {
  /** A draft kept for the open entry that differs from it, until decided. */
  offer: Pick<StoredDraft, "savedAt"> | null;
  restore: () => void;
  discard: () => void;
  /** Forget the open entry's kept draft, as when its edits are discarded. */
  forget: () => void;
}

/**
 * Keeps an entry's unsaved edits in this browser, so a reload or a crash
 * does not lose them, and offers them back when the entry opens again.
 * Storage that is unavailable leaves Studio working without recovery.
 */
export function useDraftRecovery(input: {
  principalId: string | null;
  entityType: string | null;
  editor: EditorWorkflowState;
  hasUnsavedChanges: boolean;
  fields: readonly FieldDescriptor[];
  dispatch: (action: EditorWorkflowAction) => void;
  storage?: Storage | undefined;
  now?: () => number;
  /** How long typing pauses before a draft is kept. */
  delay?: number;
}): DraftRecovery {
  const { editor, hasUnsavedChanges, dispatch } = input;
  const now = input.now ?? Date.now;
  const delay = input.delay ?? 500;
  const storage = input.storage ?? browserStorage();
  const key =
    input.principalId && input.entityType && editor.mode.kind !== "browse"
      ? draftKey(
          input.principalId,
          editorDocumentKey(input.entityType, editor.mode),
        )
      : null;
  // Read once per entry, during render, so nothing is kept over it unseen.
  const stored = useMemo(
    () =>
      key && storage ? attempt(() => recoverDraft(storage, key, now())) : null,
    // The clock is read when the entry opens, not on every render.
    [key, storage],
  );
  const [decided, setDecided] = useState<StoredDraft | null>(null);
  const inboxId =
    editor.mode.kind === "create" ? editor.mode.inboxId : undefined;
  const entity = editor.mode.kind === "edit" ? editor.mode.entity : null;
  const baseVersionHashes = useMemo(
    () =>
      entity?.versions &&
      Object.fromEntries(
        entity.versions.map((v) => [v.language, v.contentHash]),
      ),
    [entity],
  );
  const needsReview = editor.save.kind === "conflict" || editor.needsReview;
  const differs =
    stored !== null &&
    (stored.body !== editor.body ||
      Object.entries(stored.draft).some(
        ([name, value]) =>
          JSON.stringify(value) !== JSON.stringify(editor.draft[name]),
      ) ||
      Object.entries(stored.versions ?? {}).some(([language, texts]) =>
        versionChanged(texts, editor.versions?.[language]),
      ));
  const offer = stored && differs && decided !== stored ? stored : null;
  const secretFields = input.fields
    .filter((field) => field.secret === true)
    .map((field) => field.name);

  const creation = useRef<{ key: string; value: string } | null>(null);
  useEffect(() => {
    if (!key || !storage || offer) {
      creation.current = null;
      return;
    }
    // The first save changes the recovery key. Retire only this tab's copy,
    // and only once later edits are safe under the assigned entry's key.
    const retireCreation = (): void => {
      const previous = creation.current;
      creation.current = null;
      if (
        previous &&
        entity &&
        input.principalId &&
        previous.key ===
          draftKey(input.principalId, `${entity.entityType}:create`) &&
        previous.key !== key &&
        storage.getItem(previous.key) === previous.value
      ) {
        forgetDraft(storage, previous.key);
      }
    };
    if (!hasUnsavedChanges) {
      attempt(() => {
        forgetDraft(storage, key);
        retireCreation();
      });
      return;
    }
    const timer = setTimeout(() => {
      attempt(() => {
        const value = keepDraft(storage, key, {
          ...(inboxId && { inboxId }),
          draft: editor.draft,
          body: editor.body,
          ...(editor.versions && { versions: editor.versions }),
          ...(entity && { baseContentHash: entity.contentHash }),
          ...(baseVersionHashes && { baseVersionHashes }),
          ...(needsReview && { needsReview }),
          ...(editor.writtenFrom && { writtenFrom: editor.writtenFrom }),
          savedAt: now(),
          secretFields,
        });
        if (entity) retireCreation();
        else creation.current = { key, value };
      });
    }, delay);
    return (): void => clearTimeout(timer);
    // secretFields is derived from fields each render; its names are what count.
  }, [
    key,
    storage,
    offer,
    hasUnsavedChanges,
    editor.draft,
    editor.body,
    editor.versions,
    inboxId,
    entity,
    baseVersionHashes,
    needsReview,
    editor.writtenFrom,
  ]);

  return {
    offer: offer ? { savedAt: offer.savedAt } : null,
    restore: (): void => {
      if (!stored || !key || saveUnderWay(editor.save.kind)) return;
      const stale =
        entity &&
        (stored.needsReview === true ||
          stored.baseContentHash !== entity.contentHash ||
          (stored.versions &&
            versionChanged(stored.baseVersionHashes, baseVersionHashes)));
      dispatch({
        type: "draftRestored",
        ...(stored.inboxId &&
          input.entityType === "note" && { inboxId: stored.inboxId }),
        ...(stale && { needsReview: true }),
        draft: stored.draft,
        body: stored.body,
        versions: stored.versions,
        writtenFrom: stored.writtenFrom,
      });
      setDecided(stored);
    },
    discard: (): void => {
      if (key && storage) attempt(() => forgetDraft(storage, key));
      setDecided(stored);
    },
    forget: (): void => {
      if (key && storage) attempt(() => forgetDraft(storage, key));
    },
  };
}

function browserStorage(): Storage | undefined {
  return attempt(() => window.localStorage) ?? undefined;
}

/** Storage can be blocked or full; recovery is a convenience, never a failure. */
function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    // A browser that refuses storage simply keeps no drafts.
    return null;
  }
}
