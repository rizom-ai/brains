/** @jsxImportSource react */
import type { Room, RoomInvitation } from "@brains/contracts";
import type { ReactElement } from "react";
import { RoomFace, SquareFace } from "./room-face";
import { roomPreview } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

const GROUPS: { label: string; has: (room: Room) => boolean }[] = [
  {
    label: "Rooms",
    has: ({ kind, about }) =>
      !about && ["team", "group", "room"].includes(kind),
  },
  { label: "About an entry", has: ({ about }) => about !== undefined },
  {
    label: "People",
    has: ({ kind, about }) => !about && kind === "person",
  },
  // Heads the chats by topic too, which follow the list.
  {
    label: "With the brain",
    has: ({ kind, about }) => !about && kind === "brain",
  },
];
const ALWAYS = "With the brain";

/** Rooms and people, above the chats. Nothing in a brain without rooms. */
export function RoomList(props: {
  rooms: Room[];
  /** Of other teams, for an admin to answer. */
  invitations?: RoomInvitation[] | undefined;
  onAnswer?: ((invitation: RoomInvitation) => void) | undefined;
  activeRoomId: string | null;
  onSelect: (id: string) => void;
}): ReactElement | null {
  const { invitations = [] } = props;
  if (props.rooms.length + invitations.length === 0) return null;
  return (
    <>
      {GROUPS.map(({ label, has }) => {
        const rooms = props.rooms.filter(has);
        const asked = label === "Rooms" ? invitations : [];
        if (rooms.length + asked.length === 0 && label !== ALWAYS) return null;
        return (
          <section key={label} aria-label={label}>
            <h3 className={chatClass("", chatLayout.dayLabel)}>{label}</h3>
            {asked.map((invitation) => (
              <button
                key={invitation.roomId}
                type="button"
                className={chatClass(
                  "studio-room-invitation",
                  chatLayout.session,
                  roomStyles.row,
                )}
                onClick={() => props.onAnswer?.(invitation)}
              >
                <SquareFace name={invitation.name} />
                <span className={chatClass("", roomStyles.rowCopy)}>
                  <strong
                    className={chatClass(
                      "",
                      chatLayout.sessionTitle,
                      roomStyles.fresh,
                    )}
                  >
                    {invitation.name}
                  </strong>
                  <small className={chatClass("", roomStyles.preview)}>
                    {invitation.team.name} invites your team
                  </small>
                </span>
                <span
                  className={chatClass("", roomStyles.count)}
                  role="img"
                  aria-label="Waits for your answer"
                >
                  1
                </span>
              </button>
            ))}
            {rooms.map((room) => (
              <RoomRow
                key={room.id}
                room={room}
                active={room.id === props.activeRoomId}
                onSelect={() => props.onSelect(room.id)}
              />
            ))}
            {rooms.some(({ access }) => access === "keys-elsewhere") && (
              <p className={chatClass("", roomStyles.elsewhere)}>
                You set up messages in Element or another Matrix app first, and
                only that app can open them. Your other rooms are there too.
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}

function RoomRow(props: {
  room: Room;
  active: boolean;
  onSelect: () => void;
}): ReactElement {
  const { room, active } = props;
  const unread = active ? 0 : (room.unread ?? 0);
  return (
    <button
      type="button"
      className={chatClass(
        "studio-room-link",
        chatLayout.session,
        roomStyles.row,
        active && chatLayout.activeSession,
      )}
      aria-current={active ? "true" : undefined}
      onClick={props.onSelect}
    >
      <RoomFace room={room} />
      <span className={chatClass("", roomStyles.rowCopy)}>
        <strong
          className={chatClass(
            "",
            chatLayout.sessionTitle,
            unread > 0 && roomStyles.fresh,
          )}
        >
          {room.name}
        </strong>
        <small className={chatClass("", roomStyles.preview)}>
          {roomPreview(room)}
        </small>
      </span>
      {unread > 0 && (
        <span
          className={chatClass("studio-room-unread", roomStyles.count)}
          role="img"
          aria-label={unread === 1 ? "1 new message" : `${unread} new messages`}
        >
          {unread}
        </span>
      )}
    </button>
  );
}
