/** @jsxImportSource react */
import { lazy, Suspense, type ReactElement } from "react";
import { ForYou } from "./for-you";
import { RoomList } from "./room-list";
import type { ChatPageProps } from "./chat-page";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { StudioStatus } from "./studio-status";
import type { ChatRooms } from "./use-chat-rooms";
const ChatProjects = lazy(() => import("./chat-projects"));

/** Above the chats in the rail: what waits for the reader, projects, and rooms. */
export function ChatRailRooms(
  props: Pick<ChatPageProps, "types"> & {
    roomId: string | null | undefined;
    principal: string | undefined;
    apiPath: string | undefined;
    draftStore: StudioChatDraftStore;
    rooms: ChatRooms;
    showRoom: (id: string, messageId?: string) => void;
    projectsOpen: boolean;
    showProjects: (open: boolean) => void;
    navigateToSession: (conversationId?: string) => void;
    /** Something in the list was opened, over the conversations on a phone. */
    onOpened: () => void;
  },
): ReactElement {
  const {
    principal,
    draftStore,
    showRoom,
    projectsOpen,
    showProjects,
    navigateToSession,
  } = props;
  const { rooms, roomsQuery, setInvitation } = props.rooms;
  return (
    <>
      {principal && props.apiPath && rooms.length > 0 && (
        <ForYou
          key={principal}
          apiPath={props.apiPath}
          onOpened={props.onOpened}
        />
      )}
      {principal && props.types.some((t) => t.entityType === "project") && (
        <>
          <button
            type="button"
            className={chatClass(
              "studio-projects-link",
              chatLayout.session,
              roomStyles.row,
            )}
            aria-haspopup="dialog"
            onClick={() => showProjects(true)}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            >
              <path d="M2.5 6a2 2 0 0 1 2-2H9l2 2.5h8.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2zM3 10h18" />
            </svg>
            <strong>Projects</strong>
            <span aria-hidden="true">›</span>
          </button>
          {projectsOpen && (
            <Suspense
              fallback={
                <StudioStatus tone="busy">Loading projects…</StudioStatus>
              }
            >
              <ChatProjects
                key={principal}
                close={() => showProjects(false)}
                apiPath={props.apiPath}
                draftStore={draftStore}
                visit={(id) => {
                  showProjects(false);
                  navigateToSession(id);
                }}
              />
            </Suspense>
          )}
        </>
      )}
      <RoomList
        rooms={rooms}
        invitations={roomsQuery.data?.invitations}
        onAnswer={setInvitation}
        activeRoomId={props.roomId ?? null}
        onSelect={showRoom}
      />
    </>
  );
}
