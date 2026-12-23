/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import type { ReactElement } from "react";
import { RoomFace } from "./room-face";
import { roomPreview } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

const GROUPS: { label: string; kinds: Room["kind"][] }[] = [
  { label: "Rooms", kinds: ["team", "group", "room"] },
  { label: "People", kinds: ["person"] },
  // Heads the chats by topic too, which follow the list.
  { label: "With the brain", kinds: ["brain"] },
];

/** Rooms and people, above the chats. Nothing in a brain without rooms. */
export function RoomList(props: {
  rooms: Room[];
  activeRoomId: string | null;
  onSelect: (id: string) => void;
}): ReactElement | null {
  if (props.rooms.length === 0) return null;
  return (
    <>
      {GROUPS.map(({ label, kinds }) => {
        const rooms = props.rooms.filter(({ kind }) => kinds.includes(kind));
        if (rooms.length === 0 && !kinds.includes("brain")) return null;
        return (
          <section key={label} aria-label={label}>
            <h3 className={chatClass("", chatLayout.dayLabel)}>{label}</h3>
            {rooms.map((room) => (
              <RoomRow
                key={room.id}
                room={room}
                active={room.id === props.activeRoomId}
                onSelect={() => props.onSelect(room.id)}
              />
            ))}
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
