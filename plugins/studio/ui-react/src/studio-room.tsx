/** @jsxImportSource react */
import {
  ROOM_MESSAGE_MAX_LENGTH,
  type Room,
  type RoomMessageView,
} from "@brains/contracts";
import { Button, useFollowTail } from "@brains/app-ui-react";
import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { useStudioApi } from "./studio-api-context";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { useRoom } from "./use-room";

/** Text not sent yet, by room, while Studio stays open. */
const drafts = new Map<string, string>();

/** One room, where a conversation would be. */
export function StudioRoom(props: {
  room: Room;
  /** Hidden on a phone while the conversations are the screen. */
  phoneHidden: boolean;
  onBack: () => void;
}): ReactElement {
  const { room } = props;
  return (
    <section
      className={chatClass(
        "studio-chat-thread",
        chatLayout.thread,
        props.phoneHidden && chatLayout.threadHidden,
      )}
      aria-label={`${room.name} room`}
    >
      <header className={chatClass("", chatLayout.threadHead)}>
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
          <small className={chatClass("", chatLayout.sessionNote)}>
            {room.people
              .map(({ name, is }) => (is === "you" ? "you" : name))
              .join(", ")}
          </small>
        </div>
      </header>
      {room.access === "ready" ? (
        <RoomTalk key={room.id} room={room} />
      ) : (
        <p role="status" className={chatClass("", chatLayout.empty)}>
          {CLOSED[room.access]}
        </p>
      )}
    </section>
  );
}

const CLOSED: Record<Exclude<Room["access"], "ready">, string> = {
  starting: "The room is being set up for you. This takes a moment.",
  left: "You left this room.",
  "keys-elsewhere":
    "Another Matrix app holds the keys to your messages, so you can read this room there and not here.",
};

function RoomTalk({ room }: { room: Room }): ReactElement {
  const open = useRoom(useStudioApi(), room.id);
  const { messages, outgoing } = open;
  const last = messages?.at(-1)?.id;
  const { ref, onScroll, awayFromLatest, jumpToLatest } = useFollowTail({
    resetKey: room.id,
    contentKey: `${last}:${messages?.length}:${outgoing.length}`,
  });
  const nameOf = (id: string): string =>
    room.people.find((person) => person.id === id)?.name ??
    id.replace(/^@/, "").split(":")[0] ??
    id;
  const you = room.people.find(({ is }) => is === "you")?.id;
  return (
    <>
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        role="log"
        aria-label="Messages"
        className={chatClass("studio-room-messages", chatLayout.threadScroll)}
      >
        <div className={chatClass("", chatLayout.manuscript)}>
          {open.hasOlder && (
            <div className={chatClass("", chatLayout.turn)}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={open.readingOlder}
                onClick={open.readOlder}
              >
                {open.readingOlder ? "Loading…" : "Earlier messages"}
              </Button>
            </div>
          )}
          {!messages && !open.away && (
            <p role="status" className={chatClass("", chatLayout.empty)}>
              Opening the room…
            </p>
          )}
          {messages?.length === 0 && outgoing.length === 0 && (
            <p className={chatClass("", chatLayout.empty)}>
              Nothing has been said here yet.
            </p>
          )}
          {messages?.map((message) => (
            <RoomMessage
              key={message.id}
              message={message}
              name={nameOf(message.from)}
              own={message.from === you}
            />
          ))}
          {outgoing.map(({ sendId, text, state }) => (
            <article
              key={sendId}
              className={chatClass("", chatLayout.turn, chatLayout.userTurn)}
            >
              <p className={chatClass("", chatLayout.paragraph)}>{text}</p>
              {state === "failed" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => open.retry(sendId)}
                >
                  Not sent. Try again
                </Button>
              ) : (
                <small className={chatClass("", chatLayout.sessionNote)}>
                  Sending…
                </small>
              )}
            </article>
          ))}
        </div>
      </div>
      {awayFromLatest && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={jumpToLatest}
        >
          Newest messages
        </Button>
      )}
      {open.away && (
        <p role="alert" className={chatClass("", chatLayout.error)}>
          The room cannot be reached. Trying again…
        </p>
      )}
      <RoomComposer room={room} onSend={open.send} />
    </>
  );
}

function RoomMessage(props: {
  message: RoomMessageView;
  name: string;
  own: boolean;
}): ReactElement {
  const { body, sentAt } = props.message;
  const at = new Date(sentAt);
  const isToday = at.toDateString() === new Date().toDateString();
  return (
    <article
      className={chatClass(
        "studio-room-message",
        chatLayout.turn,
        props.own && chatLayout.userTurn,
      )}
    >
      <header className={chatClass("", chatLayout.speaker)}>
        {props.own ? "You" : props.name}
        <time
          dateTime={at.toISOString()}
          className={chatClass("", chatLayout.timestamp)}
        >
          {at.toLocaleString(undefined, {
            ...(!isToday && { dateStyle: "medium" }),
            timeStyle: "short",
          })}
        </time>
      </header>
      <p
        className={chatClass(
          "",
          chatLayout.paragraph,
          body.kind !== "text" && chatLayout.sessionNote,
        )}
      >
        {bodyText(body)}
        {body.kind === "text" && body.edited && " (edited)"}
      </p>
    </article>
  );
}

function bodyText(body: RoomMessageView["body"]): string {
  switch (body.kind) {
    case "text":
      return body.text;
    case "file":
      return `File: ${body.name}. Open it in your Matrix app for now.`;
    case "removed":
      return "This message was removed.";
    case "unreadable":
      return "This message cannot be read here yet.";
  }
}

function RoomComposer(props: {
  room: Room;
  onSend: (text: string) => void;
}): ReactElement {
  const { id, name } = props.room;
  const [text, setText] = useState(() => drafts.get(id) ?? "");
  const form = useRef<HTMLFormElement>(null);
  const change = (value: string): void => {
    setText(value);
    drafts.set(id, value);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!text.trim()) return;
    props.onSend(text.trim());
    change("");
  };
  return (
    <div className={chatClass("", chatLayout.composer)}>
      <form
        ref={form}
        onSubmit={submit}
        className={chatClass(
          "",
          chatLayout.form,
          chatLayout.phoneForm,
          chatLayout.noFiles,
        )}
      >
        <textarea
          aria-label={`Message ${name}`}
          placeholder={`Message ${name}`}
          value={text}
          maxLength={ROOM_MESSAGE_MAX_LENGTH}
          rows={1}
          className={chatClass("", chatLayout.input)}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            // Enter that picks a character in an input method sends nothing.
            if (event.key !== "Enter" || event.shiftKey) return;
            if (event.nativeEvent.isComposing) return;
            event.preventDefault();
            form.current?.requestSubmit();
          }}
        />
        <Button
          type="submit"
          size="icon"
          variant="ghost"
          xstyle={chatLayout.phoneSend}
          aria-label="Send message"
          disabled={!text.trim()}
        >
          <span className={chatClass("", chatLayout.sendSurface)}>
            <StudioPhoneIcon name="send" />
          </span>
        </Button>
      </form>
    </div>
  );
}

/** The rooms, above the conversations. Nothing in a brain without rooms. */
export function RoomList(props: {
  rooms: Room[];
  activeRoomId: string | null;
  onSelect: (id: string) => void;
}): ReactElement | null {
  if (props.rooms.length === 0) return null;
  return (
    <section aria-label="Rooms">
      <h3 className={chatClass("", chatLayout.dayLabel)}>Rooms</h3>
      {props.rooms.map(({ id, name, people }) => {
        const active = id === props.activeRoomId;
        return (
          <div key={id} className={chatClass("", chatLayout.sessionRow)}>
            <button
              type="button"
              className={chatClass(
                "studio-room-link",
                chatLayout.session,
                active && chatLayout.activeSession,
              )}
              aria-current={active ? "true" : undefined}
              onClick={() => props.onSelect(id)}
            >
              <strong className={chatClass("", chatLayout.sessionTitle)}>
                {name}
              </strong>
              <small className={chatClass("", chatLayout.sessionNote)}>
                {people.length === 1 ? "1 member" : `${people.length} members`}
              </small>
            </button>
          </div>
        );
      })}
    </section>
  );
}
