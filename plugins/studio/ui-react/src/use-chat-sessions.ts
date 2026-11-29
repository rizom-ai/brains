import { useCallback, useEffect, useState } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { ChatClient, ChatSession } from "@brains/contracts/chat";
import { studioChatWorkspacePath } from "../../src/chat-workspace";
import { studioChatKeys, type SessionView } from "./studio-chat-contracts";

/** How long a search box sits still before it becomes a request. */
const SESSION_SEARCH_DEBOUNCE_MS = 250;

export interface ChatSessionControls {
  search: string;
  view: SessionView;
  error: string | null;
  onRetry: () => void;
  onSearch: (value: string) => void;
  onView: (view: SessionView) => void;
}

export interface ChatSessionsInput {
  chatClient: Pick<ChatClient, "listSessions" | "renameSession">;
  queryClient: QueryClient;
  sessionId: string | null;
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
  const [conversationsOpen, setConversationsOpen] = useState(
    sessionId === null,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionView, setSessionView] = useState<SessionView>({
    query: "",
    archived: false,
    offset: 0,
  });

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

  const sessionsQuery = useQuery({
    queryKey: [...studioChatKeys.sessions, sessionView],
    queryFn: () => chatClient.listSessions(sessionView),
  });
  const sessions = sessionsQuery.data ?? [];
  const currentSession =
    sessions.find((session) => session.id === sessionId) ??
    queryClient
      .getQueriesData<ChatSession[]>({ queryKey: studioChatKeys.sessions })
      .flatMap(([, items]) => items ?? [])
      .find((session) => session.id === sessionId);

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
      search: sessionSearch,
      view: sessionView,
      error: sessionsQuery.error ? "Sessions could not be loaded." : null,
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
