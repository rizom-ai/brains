import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "@brains/utils/zod";
import { historyEntry, tabPlace } from "./tab-places";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { ChatClient, ChatSession } from "@brains/contracts/chat";
import { studioChatWorkspacePath } from "../../src/chat-workspace";
import { studioChatKeys, type SessionView } from "./studio-chat-contracts";
import { chatRecoveryMessage, retryChatRead } from "./chat-recovery";
import { useChatMarks, type ChatMarks } from "./use-chat-marks";

/** How long a search box sits still before it becomes a request. */
const SESSION_SEARCH_DEBOUNCE_MS = 250;

// Only the picker, never a conversation's text or attachments. Keep search
// terms out of URLs and bind the view to this exact visit to Chat.
const picker = z.object({
  open: z.boolean(),
  view: z.object({
    query: z.string().max(512),
    archived: z.boolean(),
    offset: z.number().int().min(0).max(10000),
    focus: z.enum(["pending", "pinned", "unread", "bookmarked"]).optional(),
  }),
});

export interface ChatSessionControls {
  marks: ChatMarks;
  search: string;
  view: SessionView;
  error: string | null;
  omitted: number;
  onRetry: () => void;
  onSearch: (value: string) => void;
  onView: (view: SessionView) => void;
}

export interface ChatSessionsInput {
  chatClient: Pick<ChatClient, "listSessions" | "renameSession"> &
    Partial<Pick<ChatClient, "syncChat">>;
  queryClient: QueryClient;
  sessionId: string | null;
  /** Whether a room is open in the place of a conversation. */
  roomOpen?: boolean;
  studioBasePath: string;
  navigate: (href: string, options?: { preserveWork?: boolean }) => void;
}

export interface ChatSessions {
  sessions: ChatSession[];
  currentSession: ChatSession | undefined;
  archivedSession: boolean;
  sessionControls: ChatSessionControls;
  sessionsLoading: boolean;
  navigateToSession: (conversationId?: string, preserveWork?: boolean) => void;
  /**
   * On a phone, whether the conversations are the screen shown: so when Chat
   * opens with none open, until one is chosen or started.
   */
  conversationsOpen: boolean;
  setConversationsOpen: (open: boolean) => void;
  detailsOpen: boolean;
  setDetailsOpen: (open: boolean) => void;
  /** Collapse the details panel without navigating. */
  closeDisclosures: () => void;
  /** Rename the open session; rejects when the server does not apply it. */
  renameCurrent: (title: string) => Promise<void>;
}

/**
 * The session list beside Studio Chat: its search, paging, the phone's
 * conversations screen and the details that open over a conversation. The current session is resolved from any
 * cached page, because a conversation opened by id may not be on the page the
 * rail is showing.
 */
export function useChatSessions(input: ChatSessionsInput): ChatSessions {
  const { chatClient, queryClient, sessionId, studioBasePath, navigate } =
    input;
  const entry = historyEntry();
  const { saved: restored, save } = useMemo(
    () => tabPlace(entry ? `chat:${entry}` : undefined, picker),
    [entry],
  );
  const [conversationsOpen, setConversationsOpen] = useState(
    restored?.open ?? (sessionId === null && !input.roomOpen),
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [sessionSearch, setSessionSearch] = useState(
    restored?.view.query ?? "",
  );
  const [sessionView, setSessionView] = useState<SessionView>(
    restored?.view ?? {
      query: "",
      archived: false,
      offset: 0,
    },
  );

  useEffect(() => {
    const remember = (): void => {
      const query = sessionSearch.trim();
      save({
        open: conversationsOpen,
        view:
          query === sessionView.query
            ? sessionView
            : { ...sessionView, query, offset: 0 },
      });
    };
    window.addEventListener("pagehide", remember);
    return (): void => window.removeEventListener("pagehide", remember);
  }, [conversationsOpen, sessionSearch, sessionView, save]);

  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        setSessionView((current) =>
          current.query === sessionSearch.trim()
            ? current
            : { ...current, query: sessionSearch.trim(), offset: 0 },
        ),
      SESSION_SEARCH_DEBOUNCE_MS,
    );
    return (): void => window.clearTimeout(timer);
  }, [sessionSearch]);

  const marks = useChatMarks(studioBasePath, chatClient.syncChat);
  const { focus, offset, archived, query } = sessionView;
  // A focused list is paged after filtering. Stop reading at a full page,
  // or as soon as the user changes the query. The ordinary list stays one request.
  const [incomplete, setIncomplete] = useState<{
    view: SessionView;
    count: number;
  }>();
  const omitted = incomplete?.view === sessionView ? incomplete.count : 0;
  const sessionsQuery = useQuery({
    retry: retryChatRead,
    queryKey: [
      ...studioChatKeys.sessions,
      sessionView,
      ...(focus === "pinned" ? [marks.pins] : []),
      ...(focus === "bookmarked" ? [marks.bookmarks] : []),
    ],
    queryFn: async ({ signal }): Promise<ChatSession[]> => {
      let skipped = 0;
      const finish = (items: ChatSession[]): ChatSession[] => {
        if (!signal.aborted)
          setIncomplete(
            skipped ? { view: sessionView, count: skipped } : undefined,
          );
        return items;
      };
      if (!focus)
        return finish(
          await chatClient.listSessions({ query, archived, offset }, (n) => {
            skipped = n;
          }),
        );
      const found: ChatSession[] = [];
      const seen = new Set<string>();
      for (let cursor = 0; found.length < offset + 25; cursor += 25) {
        signal.throwIfAborted();
        let missing = 0;
        const page = await chatClient.listSessions(
          {
            query,
            archived,
            offset: cursor,
          },
          (n) => {
            missing = n;
          },
        );
        skipped += missing;
        const before = seen.size;
        for (const session of page) {
          if (seen.has(session.id)) continue;
          seen.add(session.id);
          if (
            focus === "pinned"
              ? marks.pins.includes(session.id)
              : focus === "bookmarked"
                ? marks.bookmarks.some(([thread]) => thread === session.id)
                : focus === "unread"
                  ? marks.isUnread(session)
                  : session.pendingApprovals
          )
            found.push(session);
        }
        if (page.length + missing < 25 || seen.size === before) break;
      }
      return finish(found.slice(offset, offset + 25));
    },
  });
  const sessions = sessionsQuery.data ?? [];
  const currentSession =
    sessions.find((session) => session.id === sessionId) ??
    queryClient
      .getQueriesData<ChatSession[]>({ queryKey: studioChatKeys.sessions })
      .flatMap(([, items]) => items ?? [])
      .find((session) => session.id === sessionId);

  useEffect(() => {
    if (currentSession && !conversationsOpen) marks.markRead(currentSession);
  }, [currentSession?.id, currentSession?.lastActiveAt, conversationsOpen]);

  const closeDisclosures = useCallback((): void => {
    setDetailsOpen(false);
  }, []);

  const navigateToSession = useCallback(
    (conversationId?: string, preserveWork = false): void => {
      navigate(studioChatWorkspacePath(studioBasePath, conversationId), {
        preserveWork,
      });
      setConversationsOpen(false);
      closeDisclosures();
    },
    [navigate, studioBasePath, closeDisclosures],
  );

  const renameCurrent = async (title: string): Promise<void> => {
    if (!currentSession) return;
    const result = await chatClient.renameSession(currentSession.id, title);
    if (!result.renamed)
      throw new Error("The conversation could not be renamed.");
    queryClient.setQueriesData<ChatSession[]>(
      { queryKey: studioChatKeys.sessions },
      (items) =>
        items?.map((session) =>
          session.id === currentSession.id
            ? { ...session, title: result.title }
            : session,
        ),
    );
    void queryClient.invalidateQueries({ queryKey: studioChatKeys.sessions });
  };

  return {
    sessions,
    currentSession,
    archivedSession: currentSession?.archived === true,
    sessionControls: {
      marks,
      search: sessionSearch,
      view: sessionView,
      omitted: focus ? 0 : omitted,
      error: sessionsQuery.error
        ? chatRecoveryMessage(sessionsQuery.error, "Conversations")
        : omitted
          ? "Some conversations could not be loaded. Retry to check for missing sessions."
          : null,
      onRetry: (): void => {
        void sessionsQuery.refetch();
      },
      onSearch: setSessionSearch,
      onView: setSessionView,
    },
    sessionsLoading: sessionsQuery.isPending,
    navigateToSession,
    conversationsOpen,
    setConversationsOpen,
    detailsOpen,
    setDetailsOpen,
    closeDisclosures,
    renameCurrent,
  };
}
