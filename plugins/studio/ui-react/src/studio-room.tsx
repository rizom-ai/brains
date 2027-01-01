/** @jsxImportSource react */
import type { Room, RoomPerson, RoomTeam } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { Faces } from "./room-face";
import type { RoomNote } from "./room-note";
import { RoomPeople } from "./room-people";
import { RoomTalk } from "./room-talk";
import { UnlockLink } from "./room-unlock";
import { whoReads } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { usePublishPhoneBar } from "./phone-bar";
import { usePhoneLayout } from "./use-phone-layout";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";

/** One room or direct message, where a conversation would be. */
export function StudioRoom(props: {
  room: Room;
  /** The others on the team, who can be brought in. */
  team: RoomPerson[];
  /** Other teams, who can be invited. */
  teams?: RoomTeam[] | undefined;
  /** Hidden on a phone while the conversations are the screen. */
  phoneHidden: boolean;
  /** Whether they may connect a channel of another chat app. */
  isAdmin?: boolean | undefined;
  /** Leads to the entry the room is about, where they can read it. */
  entry?: { typeLabel: string; onOpen: () => void } | undefined;
  onBack: () => void;
  /** The message to show first, instead of the newest. */
  messageId?: string | undefined;
  /** Opens a new note with this in it; absent for who cannot make one. */
  onMakeNote?: ((note: RoomNote) => void) | undefined;
  /** Everything in the room was seen. */
  onSeen?: () => void;
  /** Who is in the room changed. */
  onChanged: () => Promise<unknown>;
  onLeft: () => void;
}): ReactElement {
  const { room, phoneHidden, onBack } = props;
  const api = useStudioApi();
  const [peopleOf, setPeopleOf] = useState<string>();
  const isPeopleOpen = peopleOf === room.id;
  const { about } = room;
  // On a phone this head gives way to the top bar, which has no room for them.
  const phone = usePhoneLayout();
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const readers = useQuery({
    queryKey: ["studio", "room-readers", about?.entityType, about?.entityId],
    queryFn: () =>
      about ? api.rooms.roomReaders(about) : { people: [], brainReads: true },
    enabled: isPeopleOpen && about !== undefined,
  });
  const togglePeople = (): void =>
    setPeopleOf(isPeopleOpen ? undefined : room.id);
  // On a phone the top bar is the room's head, leading back to the list.
  const [owner] = useState(() => Symbol("room"));
  usePublishPhoneBar(
    owner,
    phoneHidden
      ? null
      : {
          title: room.name,
          mode: "focused",
          note: { text: whoReads(room, true), onOpen: togglePeople },
          back: { label: "Conversations", onBack },
        },
  );
  return (
    <section
      className={chatClass(
        "studio-chat-thread",
        chatLayout.thread,
        props.phoneHidden && chatLayout.threadHidden,
      )}
      aria-label={room.name}
    >
      <header
        className={chatClass(
          "",
          chatLayout.threadHead,
          chatLayout.phoneGoneFlex,
        )}
      >
        <Button
          type="button"
          variant="ghost"
          aria-label="Back to Conversations"
          xstyle={chatLayout.compactBack}
          onClick={props.onBack}
        >
          ←
        </Button>
        <div className={chatClass("", chatLayout.headCopy)}>
          <h1 className={chatClass("", chatLayout.title)}>{room.name}</h1>
          <button
            type="button"
            className={chatClass("studio-room-who", roomStyles.who)}
            aria-expanded={isPeopleOpen}
            onClick={togglePeople}
          >
            <Faces people={room.people} />
            <span className={chatClass("", roomStyles.whoText)}>
              {whoReads(room)}
            </span>
            <span className={chatClass("", roomStyles.whoMore)}>Details</span>
          </button>
        </div>
        <div ref={setTools} className={chatClass("", roomStyles.tools)} />
      </header>
      {props.entry && (
        <div className={chatClass("studio-room-entry", roomStyles.entry)}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            xstyle={roomStyles.entryLink}
            onClick={props.entry.onOpen}
          >
            Open the {props.entry.typeLabel} →
          </Button>
        </div>
      )}
      <div className={chatClass("", roomStyles.body)}>
        <div className={chatClass("", roomStyles.talk)}>
          {room.access === "ready" || room.access === "over" ? (
            <RoomTalk
              key={JSON.stringify([
                room.id,
                props.messageId,
                room.people.find((p) => p.is === "you")?.id,
              ])}
              room={room}
              messageId={props.messageId}
              hidden={props.phoneHidden}
              onMakeNote={props.onMakeNote}
              onSeen={props.onSeen}
              teams={props.teams}
              head={phone ? undefined : tools}
            />
          ) : (
            <StudioStatus placement="page">
              {CLOSED[room.access]} <UnlockLink room={room} />
            </StudioStatus>
          )}
        </div>
        {isPeopleOpen && (
          <RoomPeople
            key={room.id}
            room={room}
            team={props.team}
            teams={props.teams ?? []}
            isAdmin={props.isAdmin ?? false}
            onChanged={props.onChanged}
            allowed={about ? (readers.data?.people ?? []) : props.team}
            onAdd={async (added) => {
              const { unreached } = await api.rooms.addToRoom({
                roomId: room.id,
                ...added,
              });
              await props.onChanged();
              return unreached;
            }}
            onWithdraw={async (teamId) => {
              await api.rooms.withdrawInvitation({ roomId: room.id, teamId });
              await props.onChanged();
            }}
            onLeave={async (withTeam) => {
              await api.rooms.leaveRoom({
                roomId: room.id,
                ...(withTeam && { withTeam }),
              });
              if (withTeam) await props.onChanged();
              else props.onLeft();
            }}
            onClose={togglePeople}
          />
        )}
      </div>
    </section>
  );
}

const CLOSED: Record<Exclude<Room["access"], "ready" | "over">, string> = {
  starting: "The room is being set up for you. This takes a moment.",
  left: "You left this room.",
  "keys-elsewhere":
    "Another Matrix app, such as Element, made the keys to your messages. So this room opens there, and not here yet.",
};
