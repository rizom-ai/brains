/** @jsxImportSource react */
import { Button, NativeSelect } from "@brains/app-ui-react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import {
  type ChatMessagesResponse,
  type ChatSession,
} from "@brains/contracts/chat";
import { useQueryClient } from "@tanstack/react-query";
import { studioChatKeys } from "./studio-chat-contracts";
import { pendingApprovalCount } from "./chat-workspace-model";
import { useState, type ReactElement } from "react";
import { usePublishPhoneBar } from "./phone-bar";
import { usePhoneLayout } from "./use-phone-layout";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chromeStyles } from "./studio-chrome.styles";
import { StudioStatus } from "./studio-status";
import {
  StudioCollectionBar,
  StudioCollectionPager,
} from "./studio-collection-controls";
import type { SessionView } from "./studio-chat-contracts";
import type { ChatMarks } from "./use-chat-marks";
import {
  conversationNote,
  groupConversations,
  pickUpNext,
} from "./chat-conversations";

// Only use already visited conversations. Never fetch a thread per rail row.
function threadStatus(
  thread: ChatMessagesResponse | undefined,
): string | undefined {
  if (!thread) return undefined;
  if (pendingApprovalCount(thread.messages) > 0) return "Needs approval";
  const cards = thread.messages.at(-1)?.cards;
  if (
    cards?.some(
      (card) => card.kind === "tool-approval" && card.state === "output-error",
    )
  )
    return "Needs attention";
  const count = cards?.reduce(
    (n, card) => n + (card.kind === "sources" ? card.sources.length : 0),
    0,
  );
  return count ? `${count} ${count === 1 ? "source" : "sources"}` : undefined;
}

/**
 * The conversations beside the open one, by the day each was last active. A
 * conversation about an entry carries the entry's title under its own.
 */
export function SessionRail(props: {
  sessions: ChatSession[];
  omitted: number;
  marks: ChatMarks;
  activeSessionId: string | null;
  hasDraft: (id: string) => boolean;
  activeStatus?: string | undefined;
  loading: boolean;
  search: string;
  view: SessionView;
  error: string | null;
  onRetry: () => void;
  onSearch: (search: string) => void;
  onView: (view: SessionView) => void;
  onNew: () => void;
  /** Whether `onNew` offers more to start than a chat with the brain. */
  startsMore?: boolean | undefined;
  onSelect: (id: string) => void;
  /** What stands above the conversations: the rooms. */
  above?: ReactElement | null;
  /** Hidden on a phone while a conversation is open over it. */
  phoneHidden?: boolean | undefined;
}): ReactElement {
  // Read once per render: the browser's clock and zone, as the reader has them.
  const now = Date.now();
  const phone = usePhoneLayout();
  const queryClient = useQueryClient();
  const pinned = props.sessions.filter((session) =>
    props.marks.pins.includes(session.id),
  );
  const groups = [
    ...(pinned.length ? [{ label: "Pinned", sessions: pinned }] : []),
    ...groupConversations(
      props.sessions.filter(
        (session) => !props.marks.pins.includes(session.id),
      ),
      now,
    ),
  ];
  const [dismissed, setDismissed] = useState(false);
  const suggestion =
    !dismissed &&
    !props.activeSessionId &&
    !props.loading &&
    !props.error &&
    !props.view.archived &&
    !props.view.offset &&
    !props.view.focus &&
    !props.search &&
    !props.view.query
      ? pickUpNext(props.sessions, props.hasDraft, props.marks.isUnread)
      : undefined;
  const searchable =
    props.view.focus !== undefined ||
    props.sessions.length > 0 ||
    props.search !== "" ||
    props.view.query !== "" ||
    props.view.archived ||
    props.view.offset > 0;
  const newButton = (
    <Button
      className="studio-chat-new"
      type="button"
      xstyle={chromeStyles.createTrigger}
      aria-label="New conversation"
      onClick={props.onNew}
    >
      <span className={chatClass("", chromeStyles.primaryFace)}>
        <StudioPhoneIcon name="chat" />
      </span>
    </Button>
  );
  // On a phone, while the conversations are the screen, the top bar is theirs.
  const [owner] = useState(() => Symbol("conversations"));
  usePublishPhoneBar(
    owner,
    props.phoneHidden === true
      ? null
      : { title: "Conversations", action: newButton },
  );
  return (
    <aside
      className={chatClass(
        "studio-chat-session-picker",
        chatLayout.conversations,
        props.phoneHidden === true && chatLayout.conversationsHidden,
      )}
      aria-label="Conversations"
    >
      <div
        className={chatClass(
          "studio-chat-session-controls",
          chatLayout.sessionControls,
        )}
      >
        <div
          className={chatClass(
            "",
            chatLayout.railHead,
            chatLayout.phoneGoneFlex,
          )}
        >
          <h2 className={chatClass("", chatLayout.railTitle)}>Conversations</h2>
          <Button
            className="studio-chat-new"
            type="button"
            variant="secondary"
            xstyle={chatLayout.newChat}
            size="sm"
            aria-label="New conversation"
            onClick={props.onNew}
          >
            {props.startsMore ? "+ New" : "+ New chat"}
          </Button>
        </div>
        {/* Nothing to search until there is a conversation, or a search or
            filter is already in play. */}
        {searchable && (
          <StudioCollectionBar
            label="Conversation search and filters"
            searchLabel="Search conversations"
            search={props.search}
            onSearch={props.onSearch}
            filterLabel="Filter"
            filterCount={
              Number(props.view.archived) + Number(!!props.view.focus)
            }
            filtered={
              Boolean(props.view.query || props.view.focus) ||
              props.view.archived
            }
            onClear={() => {
              props.onSearch("");
              props.onView({
                ...props.view,
                query: "",
                focus: undefined,
                archived: false,
                offset: 0,
              });
            }}
          >
            <NativeSelect
              xstyle={chatLayout.sessionFilterSelect}
              aria-label="Show conversations"
              value={props.view.archived ? "archived" : "active"}
              onChange={(event) =>
                props.onView({
                  ...props.view,
                  archived: event.target.value === "archived",
                  offset: 0,
                })
              }
            >
              <option value="active">Active conversations</option>
              <option value="archived">Archived conversations</option>
            </NativeSelect>
            <NativeSelect
              xstyle={chatLayout.sessionFilterSelect}
              aria-label="Filter conversations by status"
              value={props.view.focus ?? "all"}
              onChange={(event) => {
                const value = event.target.value;
                props.onView({
                  ...props.view,
                  offset: 0,
                  focus:
                    value === "pending" ||
                    value === "pinned" ||
                    value === "bookmarked" ||
                    value === "unread"
                      ? value
                      : undefined,
                });
              }}
            >
              <option value="all">All statuses</option>
              <option value="pending">Needs approval</option>
              <option value="pinned">Pinned</option>
              <option value="unread">Unread</option>
              <option value="bookmarked">Has bookmarks</option>
            </NativeSelect>
            <small
              className={chatClass(
                "",
                chatLayout.kicker,
                chatLayout.sessionShortcuts,
              )}
            >
              / Search · Alt+N New · Alt+A Review
            </small>
          </StudioCollectionBar>
        )}
      </div>
      <div
        className={chatClass(
          "studio-chat-session-list",
          chatLayout.sessionList,
        )}
      >
        {suggestion && (
          <section
            aria-label="Pick up where you left off"
            className={chatClass("", chatLayout.impact)}
          >
            <small>{suggestion.action}</small>
            <strong className={chatClass("", chatLayout.uploadName)}>
              {suggestion.thread.title}
            </strong>
            <div className={chatClass("", chatLayout.actions)}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => props.onSelect(suggestion.thread.id)}
              >
                Continue
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDismissed(true)}
              >
                Not now
              </Button>
            </div>
          </section>
        )}
        {props.above}
        {props.error ? (
          <StudioStatus
            className={chatClass("", chatLayout.railEmpty)}
            placement="section"
            tone="error"
            onRetry={props.onRetry}
            retrying={props.loading}
          >
            {props.error}
          </StudioStatus>
        ) : props.loading ? (
          <StudioStatus
            placement="section"
            tone="busy"
            className={chatClass("studio-chat-empty", chatLayout.railEmpty)}
          >
            Loading conversations…
          </StudioStatus>
        ) : props.sessions.length === 0 ? (
          <StudioStatus
            placement="section"
            className={chatClass("studio-chat-empty", chatLayout.railEmpty)}
          >
            {props.view.query || props.view.focus
              ? "No conversations match these filters."
              : props.view.offset > 0
                ? "No more conversations."
                : props.view.archived
                  ? "No archived conversations."
                  : props.startsMore
                    ? "No chats about one topic yet."
                    : "No conversations yet."}
          </StudioStatus>
        ) : null}
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h3
              aria-level={phone ? 2 : 3}
              className={chatClass("", chatLayout.dayLabel)}
            >
              {group.label}
            </h3>
            {group.sessions.map((session) => {
              const active = session.id === props.activeSessionId;
              const note = conversationNote(session, now);
              const isPinned = props.marks.pins.includes(session.id);
              const unread = !active && props.marks.isUnread(session);
              const status =
                (active ? props.activeStatus : undefined) ??
                (!active && session.pendingApprovals
                  ? "Needs approval"
                  : threadStatus(
                      queryClient.getQueryData<ChatMessagesResponse>(
                        studioChatKeys.messages(session.id),
                      ),
                    ));
              return (
                <div
                  key={session.id}
                  className={chatClass("", chatLayout.sessionRow)}
                >
                  <button
                    className={chatClass(
                      "studio-chat-session",
                      chatLayout.session,
                      active && chatLayout.activeSession,
                    )}
                    data-active={active ? "true" : "false"}
                    aria-current={active ? "true" : undefined}
                    type="button"
                    onClick={() => props.onSelect(session.id)}
                  >
                    <strong
                      className={chatClass(
                        "studio-chat-session-title",
                        chatLayout.sessionTitle,
                      )}
                    >
                      {unread && (
                        <span className={chatClass("", chatLayout.reviewFlag)}>
                          Unread ·{" "}
                        </span>
                      )}
                      {session.title}
                    </strong>
                    {session.match && (
                      <small className={chatClass("", chatLayout.sessionNote)}>
                        {session.match.excerpt}
                      </small>
                    )}
                    {status && (
                      <small
                        className={chatClass(
                          "",
                          chatLayout.sessionNote,
                          status === "Needs approval" && chatLayout.reviewFlag,
                          status === "Needs attention" && chatLayout.error,
                          status === "In progress" && chatLayout.success,
                        )}
                      >
                        <span aria-hidden="true">●</span>
                        {status}
                      </small>
                    )}
                    {(!status || note.kind !== "time") && (
                      <small
                        className={chatClass(
                          "studio-chat-session-note",
                          chatLayout.sessionNote,
                        )}
                        data-note={note.kind}
                      >
                        {note.kind === "entry" ? (
                          <>
                            <span
                              aria-hidden="true"
                              className={chatClass("", chatLayout.brainMark)}
                            />
                            {note.text}
                          </>
                        ) : note.kind === "shared" ? (
                          note.text
                        ) : (
                          <time
                            dateTime={session.lastActiveAt}
                            title={session.lastActiveAt}
                          >
                            {note.text}
                          </time>
                        )}
                      </small>
                    )}
                  </button>
                  <button
                    type="button"
                    className={chatClass(
                      "",
                      chatLayout.pin,
                      isPinned && chatLayout.reviewFlag,
                    )}
                    aria-pressed={isPinned}
                    aria-label={`${isPinned ? "Unpin" : "Pin"} ${session.title}`}
                    onClick={() => props.marks.togglePin(session.id)}
                  >
                    {isPinned ? "★" : "☆"}
                  </button>
                </div>
              );
            })}
          </section>
        ))}
        {(props.view.offset > 0 ||
          props.sessions.length + props.omitted >= 25) && (
          <StudioCollectionPager
            label="Conversation pages"
            offset={props.view.offset}
            count={props.sessions.length}
            loading={props.loading}
            hasNext={props.sessions.length + props.omitted >= 25}
            onPrevious={() =>
              props.onView({
                ...props.view,
                offset: Math.max(0, props.view.offset - 25),
              })
            }
            onNext={() =>
              props.onView({ ...props.view, offset: props.view.offset + 25 })
            }
          />
        )}
      </div>
    </aside>
  );
}
