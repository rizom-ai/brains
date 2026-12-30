import { useAction } from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import {
  presentedQuery,
  type PagePresentation,
  type PageResults,
} from "./page-presentation";
import { useCallback, useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  readChatProtocolEvents,
  type ChatCard,
  type ChatClient,
  type ChatHistoryMessage,
  type ChatMessagesResponse,
  type ChatMessage,
  type ChatEditing,
  type ChatUploadResponse,
  type ChatViewing,
} from "@brains/contracts/chat";
import {
  approvalResponseMessage,
  createStudioChatStreamState,
  reduceStudioChatStream,
  streamAssistantMessage,
  type ChatActivityEvent,
  type StudioChatApproval,
  type StudioChatStreamState,
} from "./chat-workspace-model";
import { type StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import {
  studioChatKeys,
  type ChatSuggestedAction,
} from "./studio-chat-contracts";
import { errorMessage } from "./studio-chat-errors";
import {
  chatTurnMachine,
  endedTurn,
  turnUnderWay,
  withStream,
  type ChatTurn,
  type InterruptedResponse,
} from "./chat-turn-machine";

export interface ChatStreamInput {
  chatClient: Pick<ChatClient, "streamMessages" | "getThread" | "runAction">;
  queryClient: QueryClient;
  sessionId: string | null;
  apiPath: string | undefined;
  draftStore: StudioChatDraftStore;
  draftKey: string;
  /** The draft key this render belongs to; a late reply against another is dropped. */
  currentDraftKey: RefObject<string>;
  mountedRef: RefObject<boolean>;
  /** Set when a first turn adopts its new conversation id, so the reset skips once. */
  adoptedSessionRef: RefObject<string | null>;
  uploads: ChatUploadResponse[];
  uploading: boolean;
  uploadAttemptCount: number;
  navigateToSession: (conversationId?: string, preserveWork?: boolean) => void;
  /** The page the conversation is about, as it stands: every question is about that. */
  viewing?: ChatViewing | undefined;
  presentation?: PagePresentation | undefined;
  onPageRead?: ((session: string, results: PageResults) => void) | undefined;
}

/** What a question carries besides its words. */
export interface PromptOptions {
  /** Says the entry it is about takes what the answer changes. */
  editing?: ChatEditing | undefined;
  /** Goes along in place of what is attached in the composer. */
  uploads?: ChatUploadResponse[] | undefined;
  /** What the answer is called until the history gives it an id. */
  answerId?: string | undefined;
}

export interface ChatStream {
  pendingMessages: ChatHistoryMessage[];
  stream: StudioChatStreamState | null;
  activityByMessage: ReadonlyMap<string, readonly ChatActivityEvent[]>;
  trackedJobs: { session: string; ids: string[] } | null;
  sending: boolean;
  error: string | null;
  interrupted: InterruptedResponse | null;
  /** Park the composer for an action on the conversation, or release it. */
  setSending: Dispatch<SetStateAction<boolean>>;
  setError: (value: string | null) => void;
  setPendingMessages: Dispatch<SetStateAction<ChatHistoryMessage[]>>;
  runStream: (
    conversationId: string,
    messages: ChatMessage[],
    onAccepted?: () => void,
    retry?: InterruptedResponse["retry"],
    options?: Pick<PromptOptions, "editing" | "answerId">,
  ) => Promise<boolean>;
  submitPrompt: (prompt: string, options?: PromptOptions) => Promise<void>;
  respondToApproval: (
    approval: StudioChatApproval,
    approved: boolean,
  ) => Promise<void>;
  runSuggestedAction: (action: ChatSuggestedAction) => Promise<void>;
  /** Whether a turn is in flight, so the composer can offer to stop it. */
  hasActiveStream: () => boolean;
  /**
   * Stop the turn the reader is watching. The request stays the active one, so
   * it still reports itself as stopped and releases the composer on the way out.
   */
  stopActiveStream: () => void;
  /** Drop the in-flight turn entirely; nothing further is reported. */
  abortActiveStream: () => void;
  /** Abort and clear every value this hook owns, for a conversation change. */
  reset: () => void;
}

/**
 * Produces an assistant turn: the streamed response, the optimistic copy that
 * stands in until history is authoritative, and the record of a turn that did
 * not finish. The active request is a ref because every continuation compares
 * against it to decide whether it is still the turn in flight.
 */
export function useChatStream(input: ChatStreamInput): ChatStream {
  const {
    chatClient,
    queryClient,
    sessionId,
    apiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    adoptedSessionRef,
    uploads: attached,
    uploading,
    uploadAttemptCount,
    navigateToSession,
    viewing,
  } = input;
  // The parent re-renders during streaming. Compare the visit, not callback
  // identity. Leaving and returning to the same filters is a new visit too.
  const visitKey = input.presentation
    ? JSON.stringify([
        sessionId,
        input.presentation.tool,
        input.presentation.query,
      ])
    : null;
  const visit = useRef({ key: visitKey });
  if (visit.current.key !== visitKey) visit.current = { key: visitKey };
  const pageReadRef = useRef(input.onPageRead);
  pageReadRef.current = input.onPageRead;
  const pageRef = useRef(input.presentation);
  pageRef.current = input.presentation;
  const viewingRef = useRef(viewing);
  viewingRef.current = viewing;
  const [pendingMessages, setPendingMessages] = useState<ChatHistoryMessage[]>(
    [],
  );
  const [turn, setTurn] = useState<ChatTurn>({ kind: "idle" });
  const move = useCallback(
    (step: Parameters<typeof chatTurnMachine.next>[1], next: ChatTurn): void =>
      setTurn((current) => stepped(chatTurnMachine, current, step, next)),
    [],
  );
  // History owns the final reply, but does not include transient tool events.
  const [activityByMessage, setActivityByMessage] = useState<
    ChatStream["activityByMessage"]
  >(() => new Map());
  const [trackedJobs, setTrackedJobs] =
    useState<ChatStream["trackedJobs"]>(null);
  // An action on the conversation holds the composer beside the last turn,
  // which stays on screen meanwhile.
  const [parked, setSending] = useState(false);
  const suggested = useAction();
  const { clear: clearSuggested, forget: forgetSuggested } = suggested;
  const sending = parked || suggested.running || turnUnderWay(turn);
  const [notice, setNotice] = useState<string | null>(null);
  /** One line for the conversation: the latest failure replaces any other. */
  const setError = useCallback(
    (value: string | null): void => {
      clearSuggested();
      setNotice(value);
    },
    [clearSuggested],
  );
  const activeStreamRef = useRef<AbortController | null>(null);

  const hasActiveStream = useCallback(
    (): boolean => activeStreamRef.current !== null,
    [],
  );

  const stopActiveStream = useCallback((): void => {
    activeStreamRef.current?.abort();
  }, []);

  const abortActiveStream = useCallback((): void => {
    const active = activeStreamRef.current;
    activeStreamRef.current = null;
    active?.abort();
  }, []);

  const reset = useCallback((): void => {
    abortActiveStream();
    setSending(false);
    setPendingMessages([]);
    move("reset", { kind: "idle" });
    setActivityByMessage(new Map());
    setTrackedJobs(null);
    forgetSuggested();
    setNotice(null);
  }, [abortActiveStream, move, forgetSuggested]);

  const runStream = useCallback(
    async (
      conversationId: string,
      messages: ChatMessage[],
      onAccepted?: () => void,
      retry?: InterruptedResponse["retry"],
      { editing, answerId }: Pick<PromptOptions, "editing" | "answerId"> = {},
    ): Promise<boolean> => {
      activeStreamRef.current?.abort();
      const stored = queryClient.getQueryData<ChatMessagesResponse>(
        studioChatKeys.messages(conversationId),
      );
      const startedAt = visit.current;
      const page = pageRef.current;
      const pageRead = pageReadRef.current;
      const revision = page?.revision();
      const results: Array<Parameters<typeof presentedQuery>[1][number]> = [];
      const controller = new AbortController();
      activeStreamRef.current = controller;
      setError(null);
      let stoppedByServer = false;
      let next: StudioChatStreamState = {
        ...createStudioChatStreamState(),
        messageId: answerId ?? crypto.randomUUID(),
      };
      move("submit", { kind: "submitting", stream: next });
      const show = (): void => setTurn((current) => withStream(current, next));
      // Coalesce text deltas, but never delay decisions, errors or completion.
      let frame: number | undefined;
      const cancelFrame = (): void => {
        if (frame !== undefined) window.cancelAnimationFrame(frame);
        frame = undefined;
      };
      let accepted = false;
      /** Keep the answer among the messages; the turn keeps the rest of it. */
      const retainResponse = (): void => {
        if (!next.text && next.cards.length === 0) return;
        const message = streamAssistantMessage(next);
        setPendingMessages((current) => [...current, message]);
        next = { ...next, text: "", cards: [] };
      };
      const interrupt = (interrupted: InterruptedResponse): void =>
        move("interrupt", { kind: "interrupted", stream: next, interrupted });
      try {
        const response = await chatClient.streamMessages(
          {
            id: conversationId,
            messages,
            trigger: "submit-message",
            ...(editing && { editing }),
            ...(viewingRef.current && { viewing: viewingRef.current }),
          },
          { signal: controller.signal },
        );
        accepted = true;
        move("accept", { kind: "streaming", stream: next });
        onAccepted?.();
        for await (const event of readChatProtocolEvents(response)) {
          if (activeStreamRef.current !== controller) return accepted;
          if (event.type === "abort") stoppedByServer = true;
          if ((page || pageRead) && event.type === "data-tool-result")
            results.push(event.data);
          // Capture every job before React coalesces consecutive stream events.
          if (
            event.type === "data-progress" &&
            event.data.type === "job" &&
            event.id?.startsWith("progress:")
          ) {
            const id = event.id.slice("progress:".length);
            if (id)
              setTrackedJobs((previous) => {
                const ids =
                  previous?.session === conversationId ? previous.ids : [];
                return ids.includes(id)
                  ? previous
                  : { session: conversationId, ids: [...ids, id].slice(-12) };
              });
          }
          next = reduceStudioChatStream(next, event);
          if (
            event.type === "text-delta" &&
            typeof window.requestAnimationFrame === "function"
          ) {
            frame ??= window.requestAnimationFrame(() => {
              frame = undefined;
              if (activeStreamRef.current === controller) show();
            });
          } else {
            cancelFrame();
            show();
          }
        }
        if (activeStreamRef.current !== controller) return accepted;
        cancelFrame();
        retainResponse();
        if (
          controller.signal.aborted ||
          stoppedByServer ||
          next.error !== null ||
          !next.finished
        ) {
          interrupt({
            kind:
              controller.signal.aborted || stoppedByServer
                ? "stopped"
                : next.error !== null
                  ? "failed"
                  : "disconnected",
            ...(next.error ? { detail: next.error } : {}),
            ...(retry ? { retry } : {}),
          });
          return accepted;
        }
        move("settle", { kind: "settling", stream: next });
        try {
          const authoritativeMessages =
            await chatClient.getThread(conversationId);
          if (activeStreamRef.current !== controller) return accepted;
          queryClient.setQueryData(
            studioChatKeys.messages(conversationId),
            authoritativeMessages,
          );
          setPendingMessages([]);
          // History now owns the completed turn, including its approvals.
          // Keep the live state only when this read fails.
          // Stored replies can have a different ID than the live stream. Never
          // move activity onto an older answer if the new one isn't stored yet.
          const history = authoritativeMessages.messages;
          const last = history.at(-1);
          const reply =
            history.find(
              (message) =>
                message.role === "assistant" && message.id === next.messageId,
            ) ??
            (last?.role === "assistant" &&
            !stored?.messages.some((message) => message.id === last.id)
              ? last
              : undefined);
          if (reply && next.activity.length) {
            const ids = new Set(history.map((message) => message.id));
            setActivityByMessage((current) =>
              new Map([...current].filter(([id]) => ids.has(id))).set(
                reply.id,
                next.activity,
              ),
            );
          }
          move("settle", { kind: "settling", stream: null });
          // The page as it is now: a change the person made meanwhile wins, and
          // the view the answer is about stays one click away.
          const now = pageRef.current;
          if (page && now?.tool === page.tool && mountedRef.current) {
            const query = presentedQuery(page, results);
            const unmoved =
              visit.current === startedAt && revision === page.revision();
            if (query) (unmoved ? now.show : now.offer)(query);
          }
          if (pageRead && mountedRef.current && results.length)
            pageRead(conversationId, results);
        } catch {
          // The completed response remains visible from the optimistic state;
          // a later session visit can retry the authoritative history read.
        }
        await queryClient.invalidateQueries({
          queryKey: studioChatKeys.sessions,
        });
      } catch (cause) {
        if (activeStreamRef.current !== controller) return accepted;
        retainResponse();
        interrupt({
          kind: controller.signal.aborted
            ? "stopped"
            : accepted
              ? "disconnected"
              : "failed",
          ...(!controller.signal.aborted
            ? {
                detail: errorMessage(
                  cause,
                  "Chat could not complete the response",
                ),
              }
            : {}),
          ...(accepted && retry ? { retry } : {}),
        });
      } finally {
        cancelFrame();
        if (activeStreamRef.current === controller) {
          activeStreamRef.current = null;
          setTurn(endedTurn);
        }
      }
      return accepted;
    },
    [chatClient, queryClient, move, setError],
  );

  const submitPrompt = useCallback(
    async (prompt: string, options: PromptOptions = {}): Promise<void> => {
      const text = prompt.trim();
      const { uploads = attached } = options;
      if (
        (!text && uploads.length === 0) ||
        sending ||
        uploading ||
        uploadAttemptCount > 0 ||
        // It would go out without the item it is about.
        draftStore.read(draftKey).handoff
      )
        return;
      const conversationId = sessionId ?? `web-${crypto.randomUUID()}`;
      const sentKey = studioChatDraftKey(apiPath, conversationId);
      const messageId = crypto.randomUUID();
      const uploadParts = uploads.map((upload) => ({
        type: "data-upload" as const,
        data: { ref: upload.ref },
      }));
      const parts = [
        ...(text ? [{ type: "text" as const, text }] : []),
        ...uploadParts,
      ];
      setPendingMessages((current) => [
        ...current,
        {
          id: messageId,
          role: "user",
          content: text,
          cards: uploads.map((upload): ChatCard => ({
            kind: "attachment",
            id: upload.id,
            title: upload.filename,
            attachment: {
              mediaType: upload.mediaType,
              filename: upload.filename,
              sizeBytes: upload.sizeBytes,
              url: upload.url,
              downloadUrl: upload.downloadUrl,
            },
          })),
        },
      ]);
      // The transcript owns the message from here, so the composer empties now
      // rather than when the server answers; a refusal puts the draft back. A
      // suggested action carries its own prompt and never empties the composer.
      const sentUploads = [...uploads];
      const held = draftStore.read(draftKey);
      const sentFromComposer = held.text === prompt;
      if (sentFromComposer || sentUploads.length > 0)
        draftStore.update(draftKey, {
          text: sentFromComposer ? "" : held.text,
          uploads: held.uploads.filter(
            (upload) => !sentUploads.some((sent) => sent.id === upload.id),
          ),
        });
      const accepted = await runStream(
        conversationId,
        [{ id: messageId, role: "user", parts }],
        () => {
          if (
            !sessionId &&
            mountedRef.current &&
            currentDraftKey.current === draftKey
          ) {
            draftStore.adopt(draftKey, sentKey);
            adoptedSessionRef.current = conversationId;
            navigateToSession(conversationId, true);
          }
        },
        { text: prompt, uploads: [...uploads] },
        options,
      );
      if (
        !accepted &&
        (currentDraftKey.current === sentKey ||
          (!sessionId && currentDraftKey.current === draftKey))
      ) {
        setPendingMessages((current) =>
          current.filter((message) => message.id !== messageId),
        );
        // Restore into whichever conversation the composer now shows, keeping
        // anything typed while the request was in flight.
        const key = currentDraftKey.current;
        const current = draftStore.read(key);
        const refused = { text: prompt, uploads: sentUploads };
        if (sentFromComposer && !current.text && !current.uploads.length)
          draftStore.update(key, refused);
        else draftStore.keepRetry(key, refused);
      }
    },
    [
      navigateToSession,
      sessionId,
      apiPath,
      draftStore,
      draftKey,
      currentDraftKey,
      mountedRef,
      adoptedSessionRef,
      runStream,
      sending,
      uploading,
      attached,
      uploadAttemptCount,
    ],
  );

  const respondToApproval = useCallback(
    async (approval: StudioChatApproval, approved: boolean): Promise<void> => {
      if (!sessionId || sending) return;
      await runStream(sessionId, [approvalResponseMessage(approval, approved)]);
    },
    [sessionId, runStream, sending],
  );

  const runSuggestedAction = useCallback(
    async (action: ChatSuggestedAction): Promise<void> => {
      if (action.type === "prompt") {
        await submitPrompt(action.prompt);
        return;
      }
      if (!sessionId || sending) return;
      setNotice(null);
      await suggested.run(
        async ({ current }) => {
          const stillOpen = (): boolean =>
            current() && currentDraftKey.current === draftKey;
          try {
            const result = await chatClient.runAction({
              conversationId: sessionId,
              action: {
                type: "event",
                event: action.event,
                ...(action.runId ? { runId: action.runId } : {}),
                ...(action.fromState ? { fromState: action.fromState } : {}),
              },
            });
            if (!stillOpen()) return;
            setPendingMessages((messages) => [
              ...messages,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                content: result.text,
                ...(result.cards ? { cards: result.cards } : {}),
              },
            ]);
          } finally {
            // A button can advance the run without appending a stored message.
            const refreshed = await chatClient
              .getThread(sessionId)
              .catch(() => undefined);
            if (refreshed && stillOpen())
              queryClient.setQueryData(
                studioChatKeys.messages(sessionId),
                refreshed,
              );
          }
        },
        { failed: (cause) => errorMessage(cause, "Chat action failed") },
      );
    },
    [
      chatClient,
      sessionId,
      sending,
      submitPrompt,
      queryClient,
      draftKey,
      currentDraftKey,
      suggested,
    ],
  );

  return {
    pendingMessages,
    stream: "stream" in turn ? turn.stream : null,
    activityByMessage,
    trackedJobs,
    sending,
    error: suggested.failure ?? notice,
    interrupted: turn.kind === "interrupted" ? turn.interrupted : null,
    setSending,
    setError,
    setPendingMessages,
    runStream,
    submitPrompt,
    respondToApproval,
    runSuggestedAction,
    hasActiveStream,
    stopActiveStream,
    abortActiveStream,
    reset,
  };
}
