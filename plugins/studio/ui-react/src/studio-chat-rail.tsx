/** @jsxImportSource react */
import { Button, NativeSelect } from "@brains/app-ui-react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { type ChatSession } from "@brains/contracts/chat";
import { useState, type ReactElement } from "react";
import { usePublishPhoneBar } from "./phone-bar";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chromeStyles } from "./studio-chrome.styles";
import {
  StudioCollectionBar,
  StudioCollectionPager,
} from "./studio-collection-controls";
import type { SessionView } from "./studio-chat-contracts";
import { conversationNote, groupConversations } from "./chat-conversations";

/**
 * The conversations beside the open one, by the day each was last active. A
 * conversation about an entry carries the entry's title under its own.
 */
export function SessionRail(props: {
  sessions: ChatSession[];
  activeSessionId: string | null;
  loading: boolean;
  search: string;
  view: SessionView;
  error: string | null;
  onRetry: () => void;
  onSearch: (search: string) => void;
  onView: (view: SessionView) => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  /** Hidden on a phone while a conversation is open over it. */
  phoneHidden?: boolean | undefined;
}): ReactElement {
  // Read once per render: the browser's clock and zone, as the reader has them.
  const now = Date.now();
  const searchable =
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
            size="sm"
            aria-label="New conversation"
            onClick={props.onNew}
          >
            New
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
            filterCount={props.view.archived ? 1 : 0}
            filtered={Boolean(props.view.query) || props.view.archived}
            onClear={() => {
              props.onSearch("");
              props.onView({
                ...props.view,
                query: "",
                archived: false,
                offset: 0,
              });
            }}
          >
            <NativeSelect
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
          </StudioCollectionBar>
        )}
        {props.error && (
          <p role="alert">
            {props.error}{" "}
            <Button type="button" variant="ghost" onClick={props.onRetry}>
              Retry sessions
            </Button>
          </p>
        )}
      </div>
      <div
        className={chatClass(
          "studio-chat-session-list",
          chatLayout.sessionList,
        )}
      >
        {props.loading ? (
          <p className={chatClass("studio-chat-empty", chatLayout.railEmpty)}>
            Loading conversations…
          </p>
        ) : null}
        {!props.loading && !props.error && props.sessions.length === 0 ? (
          <p className={chatClass("studio-chat-empty", chatLayout.railEmpty)}>
            {props.view.query
              ? "No conversations match this search."
              : props.view.offset > 0
                ? "No more conversations."
                : props.view.archived
                  ? "No archived conversations."
                  : "No conversations yet."}
          </p>
        ) : null}
        {groupConversations(props.sessions, now).map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h3 className={chatClass("", chatLayout.dayLabel)}>
              {group.label}
            </h3>
            {group.sessions.map((session) => {
              const active = session.id === props.activeSessionId;
              const note = conversationNote(session, now);
              return (
                <button
                  className={chatClass(
                    "studio-chat-session",
                    chatLayout.session,
                    active && chatLayout.activeSession,
                  )}
                  data-active={active ? "true" : "false"}
                  aria-current={active ? "true" : undefined}
                  type="button"
                  key={session.id}
                  onClick={() => props.onSelect(session.id)}
                >
                  <strong
                    className={chatClass(
                      "studio-chat-session-title",
                      chatLayout.sessionTitle,
                    )}
                  >
                    {session.title}
                  </strong>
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
                    ) : (
                      <time
                        dateTime={session.lastActiveAt}
                        title={session.lastActiveAt}
                      >
                        {note.text}
                      </time>
                    )}
                  </small>
                </button>
              );
            })}
          </section>
        ))}
        {(props.view.offset > 0 || props.sessions.length >= 25) && (
          <StudioCollectionPager
            label="Conversation pages"
            offset={props.view.offset}
            count={props.sessions.length}
            loading={props.loading}
            hasNext={props.sessions.length >= 25}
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
