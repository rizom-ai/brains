import type {
  CommentAction,
  CommentPassage,
  CommentThread,
} from "@brains/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommentDrafts } from "./comment-drafts";
import { studioPrincipalId } from "./ui-utils";
import { ApiError, type StudioApi } from "./api";
import { markedThreads, withThread, withoutProposal } from "./comment-model";
import { pauseForNews } from "./news-pause";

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
  /** A sheet covers the writing. Pick a passage, then confirm on this thread. */
  attaching: { threadId: string; passage?: CommentPassage } | null;
  selectReplacement: (threadId: string) => void;
  /** The passage a new comment is being written on. */
  draft: CommentPassage | null;
  drafts: CommentDrafts;
  sent: (passage: CommentPassage) => void;
  begin: (passage: CommentPassage) => void;
  cancel: () => void;
  /** The thread in view, in the text and beside it. */
  active: string | null;
  setActive: (threadId: string | null) => void;
  /** Does it, and says why not when it could not be done. */
  act: (action: CommentAction) => Promise<string | null>;
}

type Api = Pick<StudioApi, "comments">;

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
  const principal = studioPrincipalId();
  const drafts = useMemo(() => new CommentDrafts(), [key, principal]);
  const current = useRef(drafts);
  current.current = drafts;
  const [open, show] = useState(false);
  const [attaching, setAttaching] =
    useState<StudioCommentsState["attaching"]>(null);
  const setOpen = useCallback((value: boolean): void => {
    setAttaching(null);
    show(value);
  }, []);
  const [selected, setSelected] = useState<CommentPassage | null>(null);
  const [draft, setDraft] = useState<CommentPassage | null>(null);
  const [active, setActive] = useState<string | null>(null);

  // Another entry has its own passages, threads and draft.
  useEffect(() => {
    setSelected(null);
    setDraft(null);
    setActive(null);
    setOpen(false);
    setRead(null);
  }, [drafts, setOpen]);

  useEffect(() => {
    if (key === null || entityType === undefined || entityId === undefined)
      return;
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let cursor: string | undefined;
    const take = async (): Promise<boolean> => {
      const { available, threads, proposals, me, admin, seen } =
        await api.comments.fetchComments(entityType, entityId, signal);
      if (signal.aborted) return false;
      if (principal && principal !== me) {
        setRead(null);
        return false;
      }
      cursor = seen;
      setRead(
        available ? { key, threads, proposals, reader: { me, admin } } : null,
      );
      setAway(false);
      return available;
    };
    const follow = async (seen?: string): Promise<void> => {
      const next = await api.comments.waitForComments(
        entityType,
        entityId,
        seen,
        signal,
      );
      // Asked before reading, so nothing is missed between the two.
      if (next !== seen && !(await take())) return;
      setAway(false);
      if (next !== seen) return follow(cursor ?? next);
      await pauseForNews(signal);
      return follow(next);
    };
    const keepFollowing = async (): Promise<void> => {
      try {
        // A brain that keeps no comments is not asked for news of them.
        if (await take()) await follow(cursor);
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
  }, [api, key, entityType, entityId, retryMs, principal]);

  const act = useCallback(
    async (action: CommentAction): Promise<string | null> => {
      try {
        if (principal !== studioPrincipalId())
          return "Account changed. Reopen the entry.";
        const answer = await api.comments.commentAct(action, principal);
        if (current.current !== drafts) return null;
        if (
          (action.act === "open" || action.act === "answer") &&
          (!answer ||
            answer.entityType !== entityType ||
            answer.entityId !== entityId ||
            (action.act === "answer" && answer.id !== action.threadId) ||
            (action.submissionId &&
              !answer.remarks.some(
                (remark) =>
                  remark.submissionId === action.submissionId &&
                  (!principal || remark.by === principal),
              )))
        )
          return "Comment not confirmed. Check the thread before trying again.";
        setRead((now) =>
          now?.key === key
            ? {
                ...now,
                threads: withThread(now.threads, action, answer),
                proposals: withoutProposal(now.proposals, action),
              }
            : now,
        );
        if (action.act === "attach") setAttaching(null);
        if (action.act === "accept") setActive(answer?.id ?? null);
        if (action.act === "dismiss") setActive(null);
        if (action.act === "open") {
          setActive(answer?.id ?? null);
        }
        return null;
      } catch (error) {
        if (error instanceof ApiError && error.status < 500)
          return error.message;
        return action.act === "open" || action.act === "answer"
          ? "Comment not confirmed. Check the thread before trying again."
          : "Comments cannot be reached right now.";
      }
    },
    [api, key, drafts, entityType, entityId, principal],
  );

  const selectReplacement = useCallback((threadId: string): void => {
    setActive(threadId);
    setAttaching({ threadId });
    setSelected(null);
    show(false);
  }, []);
  const begin = useCallback(
    (passage: CommentPassage): void => {
      setSelected(null);
      if (attaching && !attaching.passage) {
        setAttaching({ threadId: attaching.threadId, passage });
        show(true);
        return;
      }
      setDraft(passage);
      setActive(null);
      setOpen(true);
    },
    [attaching, setOpen],
  );
  const cancel = useCallback((): void => {
    if (draft) drafts.for(draft).discard();
    setDraft(null);
  }, [draft, drafts]);
  const sent = useCallback(
    (passage: CommentPassage): void => {
      if (current.current === drafts)
        setDraft((previous) => (previous === passage ? null : previous));
    },
    [drafts],
  );

  const shown =
    read?.key === key && (!principal || principal === read.reader.me)
      ? read
      : null;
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
            attaching,
            selectReplacement,
            draft,
            drafts,
            sent,
            begin,
            cancel,
            active,
            setActive,
            act,
          }
        : undefined,
    [
      shown,
      marked,
      open,
      setOpen,
      attaching,
      selectReplacement,
      away,
      selected,
      draft,
      drafts,
      sent,
      begin,
      cancel,
      active,
      act,
    ],
  );
}
