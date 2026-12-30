/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import * as stylex from "@stylexjs/stylex";
import {
  Button,
  NativeSelect,
  useAppFetch,
  useFollowTail,
} from "@brains/app-ui-react";
import type { A2APeerAnswer } from "@brains/contracts";
import {
  createChatClient,
  type ChatHistoryMessage,
  type ChatMessagesResponse,
  type ChatUploadResponse,
} from "@brains/contracts/chat";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import type { AgentTarget } from "./api";
import type { ChatTurnProposals } from "./answer-text";
import {
  ASK_STARTERS,
  PASSAGE_CHANGED,
  answerChanges,
  askContext,
  askPlaceholder,
  asksRewrite,
  fieldOf,
  peerAnswerCards,
  peerAnswerError,
  peerPassage,
  unsavedText,
  withAnswerText,
  type AnswerChanges,
  type AskDraft,
  type AskSelection,
  type AskSubject,
  type AskedAbout,
  type AskedPassage,
} from "./ask-panel-model";
import {
  askOpeningMachine,
  selectionUploadMachine,
  type AskOpening,
  type SelectionUpload,
} from "./ask-panel-machines";
import {
  splitProposals,
  type Proposal,
  type ProposalField,
} from "./chat-proposals";
import { askStyles as s } from "./studio-ask-panel.styles";
import { Composer } from "./studio-chat-composer";
import { usePanelFocus } from "./use-panel-focus";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { resolvedApprovalRequests } from "./chat-workspace-model";
import { ChatTurn } from "./studio-chat-thread";
import { useStudioApi } from "./studio-api-context";
import { studioChatKeys } from "./studio-chat-contracts";
import { errorMessage } from "./ui-utils";
import { useChatDraft } from "./use-chat-draft";
import { useChatReaders } from "./use-chat-readers";
import type { PagePresentation } from "./page-presentation";
import { ProjectFollowup } from "./project-followup";
import { Collaboration, useCollaboration } from "./chat-collaboration";
import { useChatStream } from "./use-chat-stream";
import { useChatThread } from "./use-chat-thread";

/** The upload a selected passage goes to this brain as. */
const SELECTION_FILENAME = "selection.md";

const isSelectionUpload = (upload: ChatUploadResponse): boolean =>
  upload.filename === SELECTION_FILENAME;

/** A question put to a connected brain, which answers outside Chat. */
interface PeerTurn {
  id: string;
  at: string;
  question: string;
  agent: AgentTarget;
  rewrite: boolean;
  about: AskedPassage | null;
  passage: string;
  answer?: A2APeerAnswer;
  error?: string;
}

export interface StudioAskPanelProps {
  presentation?: PagePresentation | undefined;
  pageVersion?: string | undefined;
  viewLink?: ReactNode;
  chatApiPath: string;
  draftStore: StudioChatDraftStore;
  /** What it is about: an entry, or a page with everything it shows. */
  subject: AskSubject;
  title: string;
  typeLabel: string;
  /** The open draft, which an answer's changes go into. */
  draft: AskDraft;
  /** The passage selected in the body, which the panel is then about. */
  selection: AskSelection | null;
  onClearSelection: () => void;
  /** The fields an answer may write text for; none for who cannot edit it. */
  fields: readonly ProposalField[];
  /** Brains this one is connected to, which can be asked directly. */
  agents: readonly AgentTarget[];
  onClose: () => void;
  /** Kept, but not shown: a conversation with others is in its place. */
  hidden?: boolean | undefined;
  /** Beside the close button. */
  action?: ReactNode;
  /** The conversations about this entry to switch between. */
  tabs?: ReactNode;
}

/**
 * Ask, docked beside the editor or a page. Asking this brain is the entry's or
 * the page's own Chat conversation, which full-page Chat shows too; a connected
 * brain is asked
 * directly, as the rewrite bar did. What the person asks this brain to change
 * goes into the open draft at once, with a way back; what it only proposes,
 * and anything of another brain, waits for them. Neither goes straight into
 * the stored entry.
 */
export function StudioAskPanel(props: StudioAskPanelProps): ReactElement {
  const panelRef = useRef<HTMLElement>(null);
  usePanelFocus(
    panelRef,
    "textarea.studio-chat-message",
    "[data-studio-ask-toggle], [data-studio-editor] *",
  );
  const queryClient = useQueryClient();
  const appFetch = useAppFetch();
  const api = useStudioApi();
  const chatClient = useMemo(
    () => createChatClient({ apiPath: props.chatApiPath, fetch: appFetch }),
    [props.chatApiPath, appFetch],
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [opening, setOpening] = useState<AskOpening>("opening");
  const [attempt, setAttempt] = useState(0);
  const [whoId, setWhoId] = useState<string>("");
  const [peerTurns, setPeerTurns] = useState<PeerTurn[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectionUpload, setSelectionUpload] = useState<SelectionUpload>({
    kind: "resting",
  });
  // Sending waits until the selection is attached.
  const uploading = selectionUpload.kind === "uploading";
  // What each answer changed in the draft, until it is taken out again.
  const [changes, setChanges] = useState<ReadonlyMap<string, AnswerChanges>>(
    () => new Map(),
  );
  // What the person last applied, while the notice about it is shown.
  const [applied, setApplied] = useState<{
    notice: string;
    answerId: string;
    made: AnswerChanges;
  } | null>(null);
  // An answer comes in later: it goes into the draft as it is by then.
  const latest = useRef(props);
  latest.current = props;
  const mountedRef = useRef(false);
  const adoptedSessionRef = useRef<string | null>(null);
  const attachedRef = useRef<{ text: string; upload: ChatUploadResponse }>(
    null,
  );
  const who = props.agents.find((agent) => agent.id === whoId) ?? null;

  // The conversation about this: one per person and entry or page, kept.
  const { sourceId, itemId } = askContext(props.subject);
  useEffect(() => {
    let current = true;
    const move = (step: Parameters<typeof askOpeningMachine.next>[1]): void =>
      setOpening((from) => askOpeningMachine.next(from, step) ?? from);
    move("start");
    chatClient
      .openContextSession({
        version: 1,
        sourceId,
        itemId,
        titleSeed: (props.title.trim() || props.typeLabel).slice(0, 160),
      })
      .then(({ conversationId }) => {
        if (!current) return;
        // What was typed while it opened belongs to it.
        const early = studioChatDraftKey(props.chatApiPath, null);
        const { text, handoff } = props.draftStore.read(early);
        // A question about an item waits for that one's conversation.
        if (text && !handoff) {
          const own = studioChatDraftKey(props.chatApiPath, conversationId);
          const kept = props.draftStore.read(own).text;
          props.draftStore.update(own, {
            text: kept ? `${kept}\n${text}` : text,
          });
          props.draftStore.update(early, { text: "" });
        }
        setSessionId(conversationId);
        move("land");
      })
      .catch(() => {
        if (current) move("fail");
      });
    return (): void => {
      current = false;
    };
    // The title seeds a new conversation only; renaming must not reopen it.
  }, [chatClient, sourceId, itemId, attempt]);

  // A chat can be shared from Chat, so this is asked and not assumed.
  const work = useCollaboration();
  const { readers } = useChatReaders({ chatClient, sessionId });
  const privatePage =
    sessionId && readers && !readers.sharing && props.pageVersion
      ? props.presentation
      : undefined;
  const historyKey = privatePage
    ? JSON.stringify([sessionId, sourceId, itemId, privatePage.tool])
    : "";
  const trail = useRef<{ key: string; queries: Record<string, string>[] }>({
    key: "",
    queries: [],
  });
  useEffect(() => {
    if (trail.current.key !== historyKey)
      trail.current = { key: historyKey, queries: [] };
    if (!privatePage) return;
    const { queries } = trail.current;
    if (JSON.stringify(queries.at(-1)) !== JSON.stringify(privatePage.query))
      queries.push({ ...privatePage.query });
    if (queries.length > 40) queries.shift();
  }, [historyKey, privatePage]);

  const {
    draftStore,
    draftKey,
    currentDraftKey,
    draft,
    uploads,
    setDraft,
    setUploads,
  } = useChatDraft({
    draftStore: props.draftStore,
    apiPath: props.chatApiPath,
    sessionId,
  });
  const {
    pendingMessages,
    stream,
    sending,
    error,
    submitPrompt,
    respondToApproval,
    runSuggestedAction,
    hasActiveStream,
    stopActiveStream,
    abortActiveStream,
  } = useChatStream({
    chatClient,
    queryClient,
    onPageRead: work.receive,
    sessionId,
    apiPath: props.chatApiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    adoptedSessionRef,
    uploads,
    uploading,
    uploadAttemptCount: 0,
    navigateToSession: (conversationId) => {
      if (conversationId) setSessionId(conversationId);
    },
    ...(props.subject.kind === "page" && {
      viewing: {
        query: props.subject.query,
        ...(sessionId &&
          readers &&
          !readers.sharing &&
          props.pageVersion && { pageVersion: props.pageVersion }),
      },
      presentation:
        sessionId && readers && !readers.sharing
          ? props.presentation
          : undefined,
    }),
  });
  const { visibleMessages, historyFailed, retryHistory } = useChatThread({
    chatClient,
    sessionId,
    sending,
    pendingMessages,
    stream,
  });

  useEffect(() => {
    mountedRef.current = true;
    return (): void => {
      mountedRef.current = false;
      abortActiveStream();
    };
  }, [abortActiveStream]);

  // The selection goes to this brain as a file beside the question, and stays
  // attached for as long as the panel is about it.
  const selectionText = props.selection?.text ?? null;
  const selectionAttached = uploads.some(isSelectionUpload);
  const latestSelectionRef = useRef(selectionText);
  latestSelectionRef.current = selectionText;
  const moveUpload = useCallback(
    (
      step: Parameters<typeof selectionUploadMachine.next>[1],
      next: SelectionUpload,
    ): void =>
      setSelectionUpload((current) =>
        stepped(selectionUploadMachine, current, step, next),
      ),
    [],
  );
  const forgetFailure = useCallback(
    (): void => moveUpload("forget", { kind: "resting" }),
    [moveUpload],
  );
  useEffect(() => {
    // Uploads belong to the conversation's draft, so wait until it is open.
    if (!sessionId) return;
    if (!selectionText) {
      forgetFailure();
      if (selectionAttached)
        setUploads((current) => current.filter((u) => !isSelectionUpload(u)));
      return;
    }
    const attached = attachedRef.current;
    if (attached?.text === selectionText) {
      forgetFailure();
      if (!selectionAttached)
        setUploads((current) => [...current, attached.upload]);
      return;
    }
    if (
      selectionUpload.kind !== "resting" &&
      selectionUpload.text === selectionText
    )
      return;
    moveUpload("upload", { kind: "uploading", text: selectionText });
    chatClient
      .upload(
        new Blob([selectionText], { type: "text/markdown" }),
        SELECTION_FILENAME,
      )
      .then((upload) => {
        attachedRef.current = { text: selectionText, upload };
        // A newer selection replaces this one when its own upload lands.
        if (!mountedRef.current || latestSelectionRef.current !== selectionText)
          return;
        setUploads((existing) => [
          ...existing.filter((u) => !isSelectionUpload(u)),
          upload,
        ]);
      })
      .catch(() => {
        if (!mountedRef.current || latestSelectionRef.current !== selectionText)
          return;
        moveUpload("fail", { kind: "failed", text: selectionText });
        // The passage before this one must not go along with the question.
        setUploads((existing) => existing.filter((u) => !isSelectionUpload(u)));
      })
      .finally(() => {
        if (mountedRef.current)
          setSelectionUpload((current) =>
            current.kind === "uploading" && current.text === selectionText
              ? stepped<SelectionUpload["kind"], "end", SelectionUpload>(
                  selectionUploadMachine,
                  current,
                  "end",
                  { kind: "resting" },
                )
              : current,
          );
      });
  }, [
    chatClient,
    sessionId,
    selectionText,
    selectionAttached,
    selectionUpload,
    moveUpload,
    forgetFailure,
    setUploads,
  ]);

  // Repeat a question with its original recipient and passage. A retry must
  // not send the current selection, a newly saved body or the next draft.
  const { subject } = props;
  const askPeer = useCallback(
    (
      {
        agent,
        question,
        about,
        passage,
      }: Pick<PeerTurn, "agent" | "question" | "about" | "passage">,
      retryId?: string,
    ): void => {
      // A connected brain is sent a passage, and a page has none.
      if (subject.kind !== "entry") return;
      setNotice(null);
      const turn: PeerTurn = {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        question,
        agent,
        rewrite: asksRewrite(question) && about !== null,
        about,
        passage,
      };
      setPeerTurns((current) =>
        retryId
          ? current.map((t) => (t.id === retryId ? turn : t))
          : [...current, turn],
      );
      api
        .requestAgentAnswer({
          entityType: subject.entityType,
          id: subject.entityId,
          agent: agent.id,
          instruction: question,
          selection: passage,
        })
        .then((answer) => {
          const failure = peerAnswerError(answer);
          const result = failure ? { error: failure } : { answer };
          setPeerTurns((current) =>
            current.map((t) => (t.id === turn.id ? { ...t, ...result } : t)),
          );
        })
        .catch((failure: unknown) => {
          // A connected brain reads the saved entry, as this one does.
          const message = errorMessage(failure);
          const error = /no longer matches/i.test(message)
            ? "the selection is not saved yet. Save, then ask again."
            : message;
          setPeerTurns((current) =>
            current.map((t) => (t.id === turn.id ? { ...t, error } : t)),
          );
        });
    },
    [api, subject],
  );

  const storedMessages = (): readonly ChatHistoryMessage[] =>
    queryClient.getQueryData<ChatMessagesResponse>(
      studioChatKeys.messages(sessionId ?? ""),
    )?.messages ?? [];

  /** The passage selected now, in the text as it is. */
  const selectedPassage = (): AskedPassage | null =>
    props.selection && { ...props.selection, body: props.draft.read("body") };

  /** Asks this brain, and puts what it was asked to change in the draft. */
  const ask = async (
    question: string,
    about: AskedAbout = {
      passage: selectedPassage(),
      upload: uploads.find(isSelectionUpload),
    },
  ): Promise<void> => {
    const { draft: open, fields } = props;
    const answerId = crypto.randomUUID();
    draftStore.keepAsked(answerId, about);
    const before = new Set(storedMessages().map(({ id }) => id));
    const asked = new Map(fields.map(({ name }) => [name, open.read(name)]));
    const unsaved = unsavedText(open, fields);
    await submitPrompt(question, {
      // Only who can edit it has a text for the answer to change.
      ...(fields.length > 0 && { editing: { ...(unsaved && { unsaved }) } }),
      uploads: [
        ...uploads.filter((upload) => !isSelectionUpload(upload)),
        ...(about.upload ? [about.upload] : []),
      ],
      answerId,
    });
    const thread = storedMessages();
    const answer = thread.at(-1);
    // Only the answer to this question.
    if (
      thread.filter(({ role }) => role === "user").at(-1)?.content !==
        question ||
      answer?.role !== "assistant" ||
      before.has(answer.id)
    )
      return;
    draftStore.keepAsked(answer.id, about);
    // Never another brain's words.
    if (!mountedRef.current || answer.fromBrains?.length) return;
    const { draft: now } = latest.current;
    const made = answerChanges(
      splitProposals(answer.content, fields).proposals,
      {
        read: now.read,
        asked: (field) => asked.get(field) ?? "",
        passage: about.passage,
      },
    );
    if ("refused" in made) {
      setNotice(made.refused);
      return;
    }
    if (made.size === 0) return;
    made.forEach(({ after }, field) => now.write(field, after, []));
    setChanges((current) => new Map([...current, [answer.id, made]]));
  };

  /** Takes changes out of the text again, unless it went on since. */
  const undo = (made: AnswerChanges): void => {
    const { draft: now } = latest.current;
    if ([...made].some(([field, { after }]) => now.read(field) !== after)) {
      setNotice("The text has changed since, so it stays as it is.");
      return;
    }
    made.forEach(({ before }, field) => now.write(field, before, []));
    setChanges(
      (current) => new Map([...current].filter(([, one]) => one !== made)),
    );
    setNotice("Put back as it was.");
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const question = draft.trim();
    if (!question) return;
    setNotice(null);
    if (!who && privatePage && /^go back[.!]?$/i.test(question)) {
      const { key, queries } = trail.current;
      const previous = queries.at(-2);
      if (key !== historyKey || !previous) {
        setNotice("No earlier view in this conversation.");
        return;
      }
      queries.pop();
      privatePage.show(previous);
      setDraft("");
      return;
    }
    if (!who) {
      void ask(question);
      return;
    }
    const passage = peerPassage(props.draft.saved("body"), props.selection);
    if (passage === null) {
      setNotice(
        `Select a passage of 8,000 characters or fewer to ask ${who.label}.`,
      );
      return;
    }
    if (!passage.trim()) {
      setNotice(
        `There is nothing in this ${props.typeLabel} to ask about yet.`,
      );
      return;
    }
    askPeer({ agent: who, question, about: selectedPassage(), passage });
    setDraft("");
  };

  const apply = (
    proposal: Proposal,
    answerId: string,
    passage: AskedPassage | null,
    fromBrains: readonly string[],
  ): void => {
    const field = fieldOf(proposal);
    const before = props.draft.read(field);
    // Pressed once more, with this answer's text in the place of the passage.
    const isReplaced =
      proposal.field === "selection" &&
      applied?.answerId === answerId &&
      applied.made.get(field)?.after === before;
    const next = isReplaced
      ? { refused: PASSAGE_CHANGED }
      : withAnswerText(before, proposal, passage);
    if ("refused" in next) {
      setNotice(next.refused);
      return;
    }
    props.draft.write(field, next.text, fromBrains);
    // Ask confirms the edit. Only the editor knows whether it needs a save.
    const done =
      proposal.field === "selection"
        ? "Replaced the selected text in the draft."
        : `Updated the draft’s ${proposal.label.toLowerCase()}.`;
    setNotice(done);
    setApplied({
      notice: done,
      answerId,
      made: new Map([[field, { before, after: next.text }]]),
    });
  };

  const undoOf = (answerId: string): Pick<ChatTurnProposals, "onUndo"> => {
    const made = changes.get(answerId);
    return made ? { onUndo: (): void => undo(made) } : {};
  };

  const proposalsFor = (
    answerId: string,
    fromBrains: readonly string[],
    peer?: PeerTurn,
  ): ChatTurnProposals => ({
    fields: props.fields,
    read: props.draft.read,
    ...undoOf(answerId),
    onApply: (proposal: Proposal): void =>
      apply(
        proposal,
        answerId,
        peer ? peer.about : (draftStore.askedAbout(answerId)?.passage ?? null),
        fromBrains,
      ),
    onTryAnother: (proposal: Proposal): void => {
      if (peer) {
        askPeer(peer);
        return;
      }
      if (draft.trim()) {
        setNotice(
          "Send or clear your draft before asking for another version.",
        );
        return;
      }
      setNotice(null);
      void ask(
        `Try another ${proposal.label.toLowerCase()}.`,
        draftStore.askedAbout(answerId),
      );
    },
  });

  const resolvedApprovals = resolvedApprovalRequests(visibleMessages);
  // Chat's turns and the connected brains' answers, in the order they came.
  const turns = [
    ...visibleMessages.map((message) => ({
      at: typeof message["timestamp"] === "string" ? message["timestamp"] : "",
      key: message.id,
      node: (
        <ChatTurn
          key={message.id}
          message={message}
          client={chatClient}
          disabled={sending}
          speaker="Your brain"
          onAction={runSuggestedAction}
          onApproval={respondToApproval}
          resolvedApprovals={resolvedApprovals}
          proposals={proposalsFor(message.id, message.fromBrains ?? [])}
        />
      ),
    })),
    ...peerTurns.map((turn) => ({
      at: turn.at,
      key: turn.id,
      node: (
        <PeerExchange
          key={turn.id}
          turn={turn}
          client={chatClient}
          proposals={proposalsFor(turn.id, [turn.agent.id], turn)}
          onRetry={() => askPeer(turn, turn.id)}
        />
      ),
    })),
  ].sort((a, b) => (a.at && b.at ? a.at.localeCompare(b.at) : 0));

  // A connected brain is sent the passage itself, so it misses nothing.
  const selectionFailed =
    !who &&
    selectionUpload.kind === "failed" &&
    selectionUpload.text === selectionText;

  // The newest answer stays in view as it arrives, unless the reader scrolled up.
  const { ref: threadRef, onScroll: onThreadScroll } = useFollowTail({
    resetKey: sessionId,
    contentKey: `${turns.length}:${stream?.text.length ?? -1}:${peerTurns.filter((t) => t.answer !== undefined || t.error !== undefined).length}:${notice ?? ""}:${selectionFailed}`,
  });

  const about = props.selection
    ? "About the selection"
    : `About this ${props.typeLabel}`;
  return (
    <aside
      ref={panelRef}
      {...stylex.props(s.panel, props.hidden && s.away)}
      aria-label="Ask"
      data-studio-ask-panel=""
    >
      <header {...stylex.props(s.head)}>
        <h2 {...stylex.props(s.title)}>Ask</h2>
        <span {...stylex.props(s.about)} data-studio-ask-about="">
          {about}
          {props.selection && (
            <button
              type="button"
              {...stylex.props(s.clear)}
              aria-label={`Ask about the whole ${props.typeLabel}`}
              onClick={props.onClearSelection}
            >
              ×
            </button>
          )}
        </span>
        {props.action}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          xstyle={props.action ? s.closeBeside : s.close}
          aria-label="Close Ask"
          aria-keyshortcuts="Control+j Meta+j"
          onClick={props.onClose}
        >
          ×
        </Button>
      </header>
      {props.tabs}
      {props.agents.length > 0 && (
        <div {...stylex.props(s.who)}>
          <label htmlFor="studio-ask-who">Asking</label>
          <NativeSelect
            id="studio-ask-who"
            xstyle={s.whoSelect}
            value={whoId}
            onChange={(event) => setWhoId(event.currentTarget.value)}
          >
            <option value="">Your brain</option>
            {props.agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div
        ref={threadRef}
        onScroll={onThreadScroll}
        {...stylex.props(s.thread)}
        role="log"
        aria-label="Ask conversation"
        aria-live="polite"
      >
        {opening === "failed" ? (
          <p {...stylex.props(s.notice)}>
            Chat could not open a conversation about this {props.typeLabel}.{" "}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Try again
            </Button>
          </p>
        ) : historyFailed ? (
          <p {...stylex.props(s.notice)}>
            The conversation could not be read.{" "}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={retryHistory}
            >
              Try again
            </Button>
          </p>
        ) : turns.length === 0 ? (
          <p {...stylex.props(s.notice)}>
            {props.selection
              ? "Ask about the selected passage, or have it rewritten."
              : subject.kind === "page"
                ? "Ask about everything on this page, or say what to change on it."
                : props.fields.length > 0
                  ? `Ask about this ${props.typeLabel}, or say what to change in it. Select a passage to ask about it alone.`
                  : `Ask about this ${props.typeLabel}, or say what should happen with it.`}
          </p>
        ) : (
          turns.map((turn) => turn.node)
        )}
        {who &&
          turns.length > 0 &&
          props.draft.read("body") !== props.draft.saved("body") && (
            <p {...stylex.props(s.notice)}>
              {who.label} reads the saved version of this {props.typeLabel}.
            </p>
          )}
        {selectionFailed && (
          <p {...stylex.props(s.notice)} role="status">
            The selection could not be attached.{" "}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={forgetFailure}
            >
              Try again
            </Button>
          </p>
        )}
        {(error ?? notice) && (
          <p {...stylex.props(s.notice)} role="status">
            {error ?? notice}
            {!error && applied?.notice === notice && (
              <>
                {" "}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => undo(applied.made)}
                >
                  Undo
                </Button>
              </>
            )}
          </p>
        )}
      </div>
      {props.selection && (
        <div {...stylex.props(s.starters)} aria-label="Starters">
          {ASK_STARTERS.map((starter) => (
            <button
              key={starter.label}
              type="button"
              {...stylex.props(s.starter)}
              onClick={() => setDraft(starter.instruction)}
            >
              {starter.label}
            </button>
          ))}
        </div>
      )}
      {readers && !readers.sharing && props.viewLink}
      {sessionId && readers && !readers.sharing && (
        <ProjectFollowup key={sessionId} session={sessionId} />
      )}
      {sessionId &&
        work.offer?.session === sessionId &&
        readers &&
        !readers.sharing && (
          <Collaboration
            key={work.offer.key}
            offer={work.offer}
            chatClient={chatClient}
            dismiss={work.dismiss}
          />
        )}
      {readers && (
        <p {...stylex.props(s.sees)}>
          {readers.sharing
            ? "This chat is shared: others see it too."
            : "Only you see this."}
        </p>
      )}
      <Composer
        draft={draft}
        sending={sending}
        uploading={uploading}
        uploads={uploads.filter((upload) => !isSelectionUpload(upload))}
        uploadAttempts={[]}
        onRetryUpload={() => {}}
        onDismissUpload={() => {}}
        onDraft={setDraft}
        locked={opening !== "open"}
        onRemoveUpload={(id) =>
          setUploads((current) => current.filter((upload) => upload.id !== id))
        }
        onFiles={async () => {}}
        allowFiles={false}
        onSubmit={submit}
        onStop={hasActiveStream() ? stopActiveStream : undefined}
        placeholder={askPlaceholder({
          who: who?.label ?? null,
          selected: props.selection !== null,
          typeLabel: props.typeLabel,
        })}
      />
    </aside>
  );
}

/** A question to a connected brain and its answer, as Chat turns show them. */
function PeerExchange(props: {
  turn: PeerTurn;
  client: ReturnType<typeof createChatClient>;
  proposals: ChatTurnProposals;
  onRetry: () => void;
}): ReactElement {
  const { turn } = props;
  const question: ChatHistoryMessage = {
    id: `${turn.id}-question`,
    role: "user",
    content: turn.question,
    timestamp: turn.at,
  };
  // A rewrite of the selection is a proposal to replace it.
  const content =
    turn.answer === undefined
      ? ""
      : turn.rewrite
        ? `\`\`\`proposal selection\n${turn.answer.response.trim()}\n\`\`\``
        : turn.answer.response;
  const answer: ChatHistoryMessage = {
    id: `${turn.id}-answer`,
    role: "assistant",
    content,
    timestamp: turn.at,
    cards: turn.answer ? peerAnswerCards(turn.answer, turn.agent.label) : [],
  };
  const noAction = async (): Promise<void> => {};
  return (
    <>
      <ChatTurn
        message={question}
        client={props.client}
        disabled={false}
        onAction={noAction}
        onApproval={noAction}
      />
      {turn.error ? (
        <p className={chatClass("", chatLayout.error)} role="alert">
          {turn.agent.label} did not answer: {turn.error}{" "}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onRetry}
          >
            Ask again
          </Button>
        </p>
      ) : turn.answer === undefined ? (
        <p className={chatClass("", chatLayout.empty)}>
          Asking {turn.agent.label}…
        </p>
      ) : (
        <ChatTurn
          message={answer}
          client={props.client}
          disabled={false}
          speaker={turn.agent.label}
          onAction={noAction}
          onApproval={noAction}
          proposals={turn.rewrite ? props.proposals : undefined}
        />
      )}
    </>
  );
}
