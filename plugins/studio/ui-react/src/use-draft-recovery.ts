import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldDescriptor } from "./api";
import {
  draftCopies,
  draftKey,
  forgetDraft,
  keepDraft,
  recoverDraft,
  type StoredDraft,
} from "./draft-store";
import type { EditorDocument } from "./editor-document";
import { saveUnderWay } from "./editor-save-machine";
import {
  editorDocumentKey,
  versionChanged,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import { signingOut } from "./tab-places";

export interface DraftRecovery {
  offer: { savedAt: number; position?: string } | null;
  next?: () => void;
  restore: () => void;
  discard: () => void;
  forget: () => void;
  /** Keep the draft now; false when this browser could not keep all of it. */
  flush?: () => boolean;
  /** Offer the kept draft back once `document` has taken its place. */
  setAside?: (document: EditorDocument) => void;
}

function differs(
  stored: StoredDraft,
  editor: Pick<EditorWorkflowState, "draft" | "body" | "versions">,
): boolean {
  return (
    stored.body !== editor.body ||
    Object.entries(stored.draft).some(
      ([name, value]) =>
        JSON.stringify(value) !== JSON.stringify(editor.draft[name]),
    ) ||
    Object.entries(stored.versions ?? {}).some(([language, texts]) =>
      versionChanged(texts, editor.versions?.[language]),
    )
  );
}

interface Checkpoint {
  owner: string;
  entry: string;
  key: string;
}

/** Keep each writer's work independently. A completed save, Undo or Discard
 * retires a specific snapshot, never the last writer to a shared location. */
export function useDraftRecovery(input: {
  principalId: string | null;
  entityType: string | null;
  editor: EditorWorkflowState;
  hasUnsavedChanges: boolean;
  fields: readonly FieldDescriptor[];
  dispatch: (action: EditorWorkflowAction) => void;
  storage?: Storage | undefined;
  now?: () => number;
  delay?: number;
}): DraftRecovery {
  const {
    editor,
    hasUnsavedChanges,
    dispatch,
    principalId: owner,
    entityType,
  } = input;
  const now = input.now ?? Date.now;
  const delay = input.delay ?? 500;
  const storage = input.storage ?? attempt(() => window.localStorage);
  const entity = editor.mode.kind === "edit" ? editor.mode.entity : null;
  const entry =
    entityType &&
    editor.mode.kind !== "browse" &&
    (!entity || entity.entityType === entityType)
      ? editorDocumentKey(entityType, editor.mode)
      : null;
  const inboxId =
    editor.mode.kind === "create" ? editor.mode.inboxId : undefined;
  const baseVersionHashes = useMemo(
    () =>
      entity?.versions &&
      Object.fromEntries(
        entity.versions.map((v) => [v.language, v.contentHash]),
      ),
    [entity],
  );
  const needsReview = editor.save.kind === "conflict" || editor.needsReview;
  // Until a save is read back, a copy made meanwhile may hold what is stored.
  const unconfirmed =
    saveUnderWay(editor.save.kind) ||
    editor.save.kind === "unread" ||
    editor.save.kind === "unconfirmed";
  // Freeze the choices at open. Live edits in a different tab must not change
  // what a visible Discard button refers to, even in the same millisecond.
  const copies = useMemo(
    () =>
      owner && entry && storage
        ? (attempt(() =>
            draftCopies(storage, owner, entry, now()).filter((c) =>
              differs(c.saved, editor),
            ),
          ) ?? [])
        : [],
    [owner, entry, storage],
  );
  const [choice, setChoice] = useState<{
    copies: typeof copies;
    remaining: typeof copies;
    index: number;
  }>();
  const { remaining, index } =
    choice?.copies === copies ? choice : { remaining: copies, index: 0 };
  const offer = remaining[index];
  const current = useRef<Checkpoint | null>(null);
  const flush = useRef<(() => void) | null>(null);
  const due = useRef<number | null>(null);
  const secretFields = useMemo(
    () => input.fields.filter((f) => f.secret).map((f) => f.name),
    [input.fields],
  );

  useEffect(() => {
    const previous = current.current;
    if (
      previous &&
      (previous.owner !== owner ||
        (previous.entry !== entry &&
          !(entity && previous.entry === `${entity.entityType}:create`)))
    ) {
      current.current = null;
      due.current = null;
    }
    if (!owner || !entry || !storage) return;
    const retire = (): void => {
      if (current.current) forgetDraft(storage, current.current.key);
      current.current = null;
      due.current = null;
    };
    if (!hasUnsavedChanges) {
      attempt(retire);
      return;
    }
    const keep = (): void => {
      if (flush.current !== keep || signingOut(owner)) return;
      attempt(() => {
        const key = draftKey(owner, `@${crypto.randomUUID()}.${entry}`);
        keepDraft(storage, key, {
          ...(inboxId && { inboxId }),
          draft: editor.draft,
          body: editor.body,
          ...(editor.versions && { versions: editor.versions }),
          ...(entity && { baseContentHash: entity.contentHash }),
          ...(baseVersionHashes && { baseVersionHashes }),
          ...(needsReview && { needsReview }),
          ...(unconfirmed && { unconfirmed }),
          ...(editor.writtenFrom && { writtenFrom: editor.writtenFrom }),
          savedAt: now(),
          secretFields,
        });
        // Including first-save migration: never retire before setItem succeeds.
        retire();
        current.current = { owner, entry, key };
        flush.current = null;
      });
    };
    flush.current = keep;
    // A trailing debounce alone can leave an entire uninterrupted session at risk.
    due.current ??= Date.now() + 2000;
    const timer = setTimeout(keep, Math.min(delay, due.current - Date.now()));
    return (): void => {
      clearTimeout(timer);
      flush.current = null;
    };
  }, [
    owner,
    entry,
    storage,
    hasUnsavedChanges,
    editor.draft,
    editor.body,
    editor.versions,
    inboxId,
    entity,
    baseVersionHashes,
    needsReview,
    unconfirmed,
    editor.writtenFrom,
    secretFields,
  ]);

  useEffect(() => {
    const keep = (): void => flush.current?.();
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") keep();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", keep);
    return (): void => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", keep);
    };
  }, []);

  const keepNow = (): boolean => {
    flush.current?.();
    return (
      !hasUnsavedChanges ||
      (flush.current === null &&
        current.current !== null &&
        // A credential is never kept in the browser.
        secretFields.every(
          (name) =>
            JSON.stringify(editor.draft[name]) ===
            JSON.stringify(entity?.frontmatter[name]),
        ))
    );
  };

  return {
    offer: offer
      ? {
          savedAt: offer.saved.savedAt,
          ...(remaining.length > 1 && {
            position: `Copy ${index + 1} of ${remaining.length}`,
          }),
        }
      : null,
    ...(offer &&
      remaining.length > 1 && {
        next: (): void =>
          setChoice({
            copies,
            remaining,
            index: (index + 1) % remaining.length,
          }),
      }),
    restore: (): void => {
      if (!offer || !entry || !owner || saveUnderWay(editor.save.kind)) return;
      const stored = offer.saved;
      const stale =
        entity &&
        (stored.needsReview === true ||
          stored.baseContentHash !== entity.contentHash ||
          (stored.versions &&
            versionChanged(stored.baseVersionHashes, baseVersionHashes)));
      // Preserve any new typing made before choosing an older copy.
      flush.current?.();
      current.current = { owner, entry, key: offer.key };
      dispatch({
        type: "draftRestored",
        ...(stored.inboxId &&
          entityType === "note" && { inboxId: stored.inboxId }),
        ...(stale && { needsReview: true }),
        ...(stored.unconfirmed && { unconfirmed: true }),
        draft: stored.draft,
        body: stored.body,
        versions: stored.versions,
        writtenFrom: stored.writtenFrom,
      });
      setChoice({ copies, remaining: [], index: 0 });
    },
    discard: (): void => {
      if (storage && offer) attempt(() => forgetDraft(storage, offer.key));
      setChoice({
        copies,
        remaining: remaining.filter((copy) => copy !== offer),
        index: 0,
      });
    },
    forget: (): void => {
      flush.current = null;
      const copy = current.current;
      if (storage && copy?.owner === owner && copy.entry === entry)
        attempt(() => forgetDraft(storage, copy.key));
      current.current = null;
    },
    flush: keepNow,
    setAside: (document): void => {
      keepNow();
      const key = current.current?.key;
      const saved =
        storage && key && attempt(() => recoverDraft(storage, key, now()));
      if (!key || !saved || !differs(saved, document)) return;
      // No longer the draft being written: what is saved next leaves it alone.
      current.current = null;
      setChoice({
        copies,
        remaining: [{ key, saved }, ...remaining],
        index: 0,
      });
    },
  };
}

/** Storage can be blocked or full; recovery is a convenience, never a failure. */
function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}
