import type {
  CommentAction,
  CommentPassage,
  CommentThread,
} from "@brains/contracts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, type StudioApi } from "./api";
import { markedThreads, withThread, withoutProposal } from "./comment-model";

/** The entry whose comments are shown. */
export interface CommentedEntry {
  entityType: string;
  entityId: string;
}

/** Comments beside the open entry: what is said, and what is being done. */
export interface StudioCommentsState {
  open: boolean;
  setOpen: (open: boolean) => void;
  threads: CommentThread[];
  /** What the brain proposes as threads, for this reader to accept or dismiss. */
  proposals: CommentThread[];
  /** What the entry marks: the threads, and the proposal in view. */
  marked: CommentThread[];
  /** Who is reading, for what they may do. */
  reader: { me: string; admin: boolean };
  /** The brain cannot be reached: what is shown may be old. */
  away: boolean;
  /** The words selected in the entry now, as a passage to comment on. */
  selected: CommentPassage | null;
  setSelected: (passage: CommentPassage | null) => void;
  /** The passage a new comment is being written on. */
  draft: CommentPassage | null;
  begin: (passage: CommentPassage) => void;
  cancel: () => void;
  /** The thread in view, in the text and beside it. */
  active: string | null;
  setActive: (threadId: string | null) => void;
  /** Does it, and says why not when it could not be done. */
  act: (action: CommentAction) => Promise<string | null>;
}

type Api = Pick<StudioApi, "fetchComments" | "waitForComments" | "commentAct">;

interface Read {
  key: string;
  threads: CommentThread[];
  proposals: CommentThread[];
  reader: { me: string; admin: boolean };
}

const keyOf = (entry: CommentedEntry | null): string | null =>
  entry ? `${entry.entityType}:${entry.entityId}` : null;

/**
 * The comments on the open entry, kept as they are in the brain: read when
 * the entry opens and again whenever the brain says they changed, whoever
 * changed them and from where. Nothing in a brain that keeps no comments.
 */
export function useStudioComments(
  api: Api,
  entry: CommentedEntry | null,
  retryMs = 5000,
): StudioCommentsState | undefined {
  const key = keyOf(entry);
  const entityType = entry?.entityType;
  const entityId = entry?.entityId;
  const [read, setRead] = useState<Read | null>(null);
  const [away, setAway] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<CommentPassage | null>(null);
  const [draft, setDraft] = useState<CommentPassage | null>(null);
  const [active, setActive] = useState<string | null>(null);

  // Another entry has its own passages, threads and draft.
  useEffect(() => {
    setSelected(null);
    setDraft(null);
    setActive(null);
  }, [key]);

  useEffect(() => {
    if (key === null || entityType === undefined || entityId === undefined)
      return;
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const take = async (): Promise<boolean> => {
      const { available, threads, proposals, me, admin } =
        await api.fetchComments(entityType, entityId, signal);
      if (signal.aborted) return false;
      setRead(
        available ? { key, threads, proposals, reader: { me, admin } } : null,
      );
      setAway(false);
      return available;
    };
    const follow = async (seen?: string): Promise<void> => {
      const next = await api.waitForComments(
        entityType,
        entityId,
        seen,
        signal,
      );
      // Asked before reading, so nothing is missed between the two.
      if (next !== seen) await take();
      setAway(false);
      return follow(next);
    };
    const keepFollowing = async (): Promise<void> => {
      try {
        // A brain that keeps no comments is not asked for news of them.
        if (await take()) await follow();
      } catch (error) {
        if (signal.aborted) return;
        // An entry that cannot be read, or is gone, has no comments to wait for.
        if (
          error instanceof ApiError &&
          (error.status === 404 || error.status === 403)
        )
          return setRead(null);
        setAway(true);
        retry = setTimeout(() => void keepFollowing(), retryMs);
      }
    };
    void keepFollowing();
    return (): void => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [api, key, entityType, entityId, retryMs]);

  const act = useCallback(
    async (action: CommentAction): Promise<string | null> => {
      try {
        const answer = await api.commentAct(action);
        setRead((now) =>
          now?.key === key
            ? {
                ...now,
                threads: withThread(now.threads, action, answer),
                proposals: withoutProposal(now.proposals, action),
              }
            : now,
        );
        if (action.act === "accept") setActive(answer?.id ?? null);
        if (action.act === "dismiss") setActive(null);
        if (action.act === "open") {
          setDraft(null);
          setActive(answer?.id ?? null);
        }
        return null;
      } catch (error) {
        return error instanceof ApiError
          ? error.message
          : "Comments cannot be reached right now.";
      }
    },
    [api, key],
  );

  const begin = useCallback((passage: CommentPassage): void => {
    setDraft(passage);
    // Those words are spoken for: the next selection is another passage.
    setSelected(null);
    setActive(null);
    setOpen(true);
  }, []);
  const cancel = useCallback((): void => setDraft(null), []);

  const shown = read?.key === key ? read : null;
  const marked = useMemo(
    () => (shown ? markedThreads(shown.threads, shown.proposals, active) : []),
    [shown, active],
  );
  return useMemo(
    () =>
      shown
        ? {
            open,
            setOpen,
            threads: shown.threads,
            proposals: shown.proposals,
            marked,
            reader: shown.reader,
            away,
            selected,
            setSelected,
            draft,
            begin,
            cancel,
            active,
            setActive,
            act,
          }
        : undefined,
    [shown, marked, open, away, selected, draft, begin, cancel, active, act],
  );
}
