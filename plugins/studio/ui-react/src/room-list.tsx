/** @jsxImportSource react */
import type { Room, RoomInvitation } from "@brains/contracts";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { WatchStatus } from "./room-watch";
import { Button } from "@brains/app-ui-react";
import { newAlert, roomAlerts, useRoomFocus } from "./room-focus";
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
  onSelect: (id: string, messageId?: string) => void;
}): ReactElement | null {
  const { invitations = [] } = props;
  const [inbox, setInbox] = useState(false);
  const mentions = props.rooms
    .flatMap((room) =>
      room.access === "ready"
        ? (room.recent ?? [])
            .filter((m) => m.mentioned)
            .map((item) => ({ room, item }))
        : [],
    )
    .sort((a, b) => b.item.sentAt - a.item.sentAt);
  if (props.rooms.length + invitations.length === 0) return null;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-expanded={inbox}
        onClick={() => setInbox(!inbox)}
      >
        Mentions
      </Button>
      <WatchStatus />
      {inbox && (
        <section aria-label="Recent mentions">
          <small>
            From each room’s latest 20 events, including muted rooms.
          </small>
          {!mentions.length && <p>No recent mentions.</p>}
          {mentions.map(({ room, item }) => (
            <button
              type="button"
              className={chatClass("", chatLayout.session, roomStyles.row)}
              key={JSON.stringify([room.id, item.id])}
              onClick={() => props.onSelect(room.id, item.id)}
            >
              <span className={chatClass("", roomStyles.rowCopy)}>
                <strong
                  className={chatClass(
                    "",
                    chatLayout.sessionTitle,
                    item.fresh && roomStyles.fresh,
                  )}
                >
                  {room.name} ·{" "}
                  {room.people.find((p) => p.id === item.from)?.name ??
                    item.from}
                </strong>
                <small className={chatClass("", roomStyles.preview)}>
                  {item.preview}
                </small>
              </span>
            </button>
          ))}
        </section>
      )}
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

export function RoomAlert({
  rooms,
  active,
  open,
}: {
  rooms: Room[];
  active: string | null;
  open: (roomId: string, id: string) => void;
}): ReactElement | null {
  const prior = useRef<Room[]>([]);
  const [notice, setNotice] = useState<ReturnType<typeof newAlert>>();
  useEffect(() => {
    const next = newAlert(prior.current, rooms, active);
    prior.current = rooms;
    if (next) setNotice(next);
  }, [rooms, active]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 12000);
    return (): void => clearTimeout(timer);
  }, [notice]);
  const room = rooms.find(
    (r) => r.id === notice?.roomId && r.access === "ready",
  );
  return room && notice && active !== room.id ? (
    <AlertBody
      room={room}
      id={notice.id}
      close={() => setNotice(undefined)}
      open={() => {
        open(room.id, notice.id);
        setNotice(undefined);
      }}
    />
  ) : null;
}
function AlertBody({
  room,
  id,
  open,
  close,
}: {
  room: Room;
  id: string;
  open: () => void;
  close: () => void;
}): ReactElement | null {
  const focus = useRoomFocus(room);
  const item = roomAlerts(room, focus).find((m) => m.id === id);
  if (!item) return null;
  const followed = item.thread && focus.follow?.includes(item.thread);
  return (
    <div className={chatClass("", roomStyles.alert)}>
      <span role="status" className={chatClass("", roomStyles.preview)}>
        {item.mentioned ? "Mention" : followed ? "Thread reply" : "New message"}{" "}
        · {room.name}
      </span>
      <Button size="sm" variant="secondary" type="button" onClick={open}>
        Open
      </Button>
      <Button
        size="sm"
        variant="ghost"
        type="button"
        aria-label="Dismiss room notification"
        onClick={close}
      >
        ×
      </Button>
    </div>
  );
}

function RoomRow(props: {
  room: Room;
  active: boolean;
  onSelect: () => void;
}): ReactElement {
  const { room, active } = props;
  const focus = useRoomFocus(room);
  const unread =
    active || focus.mode === "muted"
      ? 0
      : focus.mode === "all"
        ? (room.unread ?? 0)
        : roomAlerts(room, focus).length;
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
          {focus.mode === "muted"
            ? "Muted · "
            : focus.mode === "mentions"
              ? "Mentions & follows · "
              : ""}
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
