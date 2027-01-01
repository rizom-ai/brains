/** @jsxImportSource react */
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { VisuallyHidden } from "radix-ui";
import { ConversationIndex } from "./studio-chat-index";
import type { ChatCard, ChatHistoryMessage } from "@brains/contracts/chat";
import { useId, useRef, useState, type ReactElement } from "react";
import { usePublishPhoneBar } from "./phone-bar";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chromeStyles } from "./studio-chrome.styles";
import { openStudioPalette } from "./palette-events";
import type { StudioChatStreamState } from "./chat-workspace-model";
import { ConversationContext } from "./studio-chat-context-panel";
import { CHAT_UPLOAD_GUIDANCE } from "./studio-chat-contracts";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { StudioStatus } from "./studio-status";
import { isPlainLinkClick } from "./link-click";
import { conversationSubject } from "./chat-conversations";
import { StudioChatSessionRename } from "./studio-chat-session-rename";
import type { ChatSessions } from "./use-chat-sessions";
import type { ChatDelete } from "./use-chat-delete";
import type { ChatReadersState } from "./use-chat-readers";
import {
  ChatShareButton,
  ChatSharing,
  ChatWho,
  whoReadsChat,
} from "./studio-chat-sharing";

/**
 * The conversation's title, what it is about, and its details. On a phone it
 * leads back to the conversations it opened over.
 */
export function StudioChatThreadHead(props: {
  sessionId: string | null;
  sessions: ChatSessions;
  tools: (leave: (action: () => void) => void) => ReactElement;
  archiving: boolean;
  /** Archiving waits while anything is sending, uploading or drafted. */
  archiveBlocked: boolean;
  /** The composer holds text or uploads the archive would strand. */
  draftPending: boolean;
  canvasOpen: boolean;
  onArchive: () => void;
  deletion: ChatDelete;
  contextCards: ChatCard[];
  messages: ChatHistoryMessage[];
  bookmarks: string[];
  jump: (id: string) => void;
  /** The files sent in the conversation. */
  uploads: readonly { filename: string }[];
  progress: StudioChatStreamState["progress"];
  /** Whether a phone shows the thread rather than the conversations. */
  phoneShown: boolean;
  studioBasePath: string;
  onOpenEntry: (href: string) => void;
  onAccount: () => void;
  readers: ChatReadersState;
}): ReactElement {
  const {
    currentSession,
    archivedSession,
    setConversationsOpen,
    detailsOpen,
    setDetailsOpen,
    renameCurrent,
  } = props.sessions;
  const detailsTrigger = useRef<HTMLSpanElement>(null);
  // Why Archive and Delete wait, on screen rather than in a tooltip.
  const blockedId = useId();
  const blockedReason = props.canvasOpen
    ? "Close the canvas before archiving or deleting."
    : props.draftPending
      ? "Send or clear the draft before archiving or deleting."
      : undefined;
  const subject = currentSession
    ? conversationSubject(currentSession, props.studioBasePath)
    : null;
  const about = subject?.title ?? currentSession?.contextHandoff?.titleSeed;
  const entryHref = subject?.href;
  const title =
    currentSession?.title ??
    (props.sessionId ? "Conversation" : "New conversation");
  const { readers } = props.readers;
  // Whose chat it is decides about it; the others only read and write in it.
  const isOwn = currentSession?.shared?.owner === undefined;
  const afterDetails = useRef<(() => void) | null>(null);
  const leaveDetails = (action: () => void): void => {
    afterDetails.current = action;
    setDetailsOpen(false);
  };
  const detailsButton = (phone: boolean): ReactElement => (
    <Button
      type="button"
      variant="ghost"
      xstyle={phone ? chromeStyles.phoneTool : chatLayout.toolbarButton}
      aria-label="Conversation details and options"
      aria-haspopup="dialog"
      aria-expanded={detailsOpen}
      onClick={() => setDetailsOpen(true)}
    >
      {phone ? <StudioPhoneIcon name="more" /> : "•••"}
    </Button>
  );
  // On a phone the top bar is the thread's head, leading back to the list.
  const [owner] = useState(() => Symbol("chat thread"));
  usePublishPhoneBar(
    owner,
    props.phoneShown
      ? {
          title,
          mode: "focused",
          ...(readers && {
            note: { text: whoReadsChat(readers), onOpen: props.readers.open },
          }),
          back: {
            label: "Conversations",
            onBack: (): void => setConversationsOpen(true),
          },
          action: (
            <>
              {props.sessionId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  xstyle={chromeStyles.phoneTool}
                  aria-label="New conversation"
                  onClick={() => props.sessions.navigateToSession()}
                >
                  <StudioPhoneIcon name="chat" />
                </Button>
              )}
              {detailsButton(true)}
            </>
          ),
        }
      : null,
  );

  return (
    <>
      {/* Neither title bar takes a row while typing sideways. */}
      <VisuallyHidden.Root asChild>
        <h1 className={chatClass("", chatLayout.keyboardTitle)}>{title}</h1>
      </VisuallyHidden.Root>
      <header
        className={chatClass(
          "studio-chat-thread-head",
          chatLayout.threadHead,
          chatLayout.phoneGoneFlex,
        )}
      >
        <Button
          type="button"
          variant="ghost"
          aria-label="Back to Conversations"
          xstyle={chatLayout.compactBack}
          onClick={() => setConversationsOpen(true)}
        >
          ←
        </Button>
        <div className={chatClass("", chatLayout.subject)}>
          <div className={chatClass("", chatLayout.headCopy)}>
            <h1
              className={chatClass(
                "studio-chat-session-heading",
                chatLayout.title,
              )}
              title={currentSession?.title}
            >
              {title}
            </h1>
            <ChatWho state={props.readers} />
          </div>
          {/* What the conversation is about, and the way to it: one link, so the
            title keeps its room. */}
          {about && entryHref !== undefined ? (
            <a
              href={entryHref}
              className={chatClass(
                "studio-chat-about studio-chat-open-entry",
                chatLayout.about,
              )}
              data-studio-chat-about=""
              title={`Open ${about}`}
              onClick={(event) => {
                if (!isPlainLinkClick(event)) return;
                event.preventDefault();
                props.onOpenEntry(entryHref);
              }}
            >
              About: {about}
            </a>
          ) : about ? (
            <span
              className={chatClass("studio-chat-about", chatLayout.about)}
              data-studio-chat-about=""
            >
              About: {about}
            </span>
          ) : null}
        </div>
        <div
          className={chatClass("studio-chat-head-actions", chatLayout.toolbar)}
        >
          <ChatShareButton state={props.readers} />
          <span ref={detailsTrigger}>{detailsButton(false)}</span>
        </div>
      </header>
      <ChatSharing state={props.readers} />
      <Dialog
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) props.deletion.cancelDelete();
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Back to whichever ••• opened it: the head's, or the phone bar's.
            const triggers = document.querySelectorAll<HTMLButtonElement>(
              '[aria-label="Conversation details and options"]',
            );
            (
              [...triggers].find((button) => button.offsetParent !== null) ??
              detailsTrigger.current?.querySelector("button")
            )?.focus();
            const action = afterDetails.current;
            afterDetails.current = null;
            action?.();
          }}
        >
          <DialogTitle>Conversation details</DialogTitle>
          <div className={chatClass("studio-chat-details", chatLayout.details)}>
            <p>{currentSession?.title ?? "New conversation"}</p>
            {readers && (
              <Button
                type="button"
                variant="outline"
                onClick={() => leaveDetails(props.readers.open)}
              >
                {readers.owned
                  ? "Who can see this chat"
                  : "Who reads this chat"}
              </Button>
            )}
            {props.tools(leaveDetails)}
            <ConversationIndex
              messages={props.messages}
              bookmarks={props.bookmarks}
              jump={(id) => leaveDetails(() => props.jump(id))}
            />
            <div className={chatClass("", chatLayout.phoneCommands)}>
              {entryHref && (
                <a
                  href={entryHref}
                  className={chatClass(
                    "studio-chat-open-entry",
                    chatLayout.openEntry,
                  )}
                  onClick={(event) => {
                    if (!isPlainLinkClick(event)) return;
                    event.preventDefault();
                    leaveDetails(() => props.onOpenEntry(entryHref));
                  }}
                >
                  Open {about ?? "entry"} →
                </a>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => leaveDetails(openStudioPalette)}
              >
                Search and commands
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => leaveDetails(props.onAccount)}
              >
                Account
              </Button>
            </div>
            <div
              className={chatClass(
                "studio-chat-session-actions",
                chatLayout.actions,
              )}
            >
              {currentSession && isOwn && (
                <StudioChatSessionRename
                  key={currentSession.id}
                  title={currentSession.title}
                  onRename={renameCurrent}
                />
              )}
              {archivedSession && (
                <StudioStatus tone="info">
                  Archived conversation. New messages here remain archived.
                </StudioStatus>
              )}
              {props.sessionId && isOwn && !archivedSession ? (
                <Button
                  className="studio-chat-header-action"
                  variant="ghost"
                  type="button"
                  onClick={props.onArchive}
                  disabled={props.archiveBlocked}
                  aria-describedby={blockedReason ? blockedId : undefined}
                >
                  {props.archiving ? "Archiving…" : "Archive"}
                </Button>
              ) : null}
              {props.sessionId &&
                isOwn &&
                (props.deletion.confirming ? (
                  <section
                    role="group"
                    aria-label="Confirm conversation deletion"
                  >
                    <p>
                      Delete this conversation permanently? This cannot be
                      undone.
                    </p>
                    <p>
                      Deleting history does not undo completed actions or
                      guarantee that remote work has stopped.
                    </p>
                    {props.deletion.deleteError && (
                      <StudioStatus tone="error">
                        {props.deletion.deleteError}
                      </StudioStatus>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      autoFocus
                      aria-label="Cancel conversation deletion"
                      disabled={props.deletion.deleting}
                      onClick={props.deletion.cancelDelete}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      aria-label="Permanently delete conversation"
                      disabled={props.archiveBlocked}
                      onClick={() => void props.deletion.confirmDelete()}
                    >
                      {props.deletion.deleting
                        ? "Deleting…"
                        : "Delete permanently"}
                    </Button>
                  </section>
                ) : (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label="Delete conversation"
                    disabled={props.archiveBlocked}
                    aria-describedby={blockedReason ? blockedId : undefined}
                    onClick={props.deletion.requestDelete}
                  >
                    Delete conversation
                  </Button>
                ))}
              {blockedReason && <p id={blockedId}>{blockedReason}</p>}
            </div>
            <details>
              <summary>Sources and attachments</summary>
              <ConversationContext
                cards={props.contextCards}
                progress={props.progress}
                linked={
                  about !== undefined
                    ? { title: about, href: entryHref }
                    : undefined
                }
                uploads={props.uploads}
                onOpenEntry={props.onOpenEntry}
              />
            </details>
            <details>
              <summary>File types and limits</summary>
              <p id="studio-chat-upload-guidance">{CHAT_UPLOAD_GUIDANCE}</p>
            </details>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
