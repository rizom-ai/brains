/** @jsxImportSource react */
import {
  ROOM_FILE_MAX_BYTES,
  ROOM_IMAGE_TYPES,
  ROOM_MESSAGE_MAX_LENGTH,
  type Room,
  type RoomMessageView,
  type RoomPerson,
} from "@brains/contracts";
import { Button, useFollowTail } from "@brains/app-ui-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import {
  completeMention,
  mentionedIn,
  mentionSuggestions,
} from "./room-mentions";
import { flushSync } from "react-dom";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { usePublishPhoneBar } from "./phone-bar";
import { useStudioApi } from "./studio-api-context";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { useRoom, type RoomDraft } from "./use-room";

/** Text not sent yet, by room, while Studio stays open. */
const drafts = new Map<string, string>();

/** One room, where a conversation would be. */
export function StudioRoom(props: {
  room: Room;
  /** Hidden on a phone while the conversations are the screen. */
  phoneHidden: boolean;
  onBack: () => void;
  /** Everything in the room was seen. */
  onSeen?: () => void;
}): ReactElement {
  const { room, phoneHidden, onBack } = props;
  // On a phone the top bar is the room's head, leading back to the list.
  const [owner] = useState(() => Symbol("room"));
  usePublishPhoneBar(
    owner,
    phoneHidden
      ? null
      : {
          title: room.name,
          mode: "focused",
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
      aria-label={`${room.name} room`}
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
          <small className={chatClass("", chatLayout.sessionNote)}>
            {room.people
              .map(({ name, is }) => (is === "you" ? "you" : name))
              .join(", ")}
          </small>
        </div>
      </header>
      {room.access === "ready" ? (
        <RoomTalk
          key={room.id}
          room={room}
          hidden={props.phoneHidden}
          onSeen={props.onSeen}
        />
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

function RoomTalk({
  room,
  hidden,
  onSeen,
}: {
  room: Room;
  hidden: boolean;
  onSeen: (() => void) | undefined;
}): ReactElement {
  const api = useStudioApi();
  const open = useRoom(api, room.id);
  const [answering, setAnswering] = useState<string>();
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
  const brain = room.people.find(({ is }) => is === "brain")?.id;
  const quoteOf = (id: string): string => {
    const message = messages?.find((one) => one.id === id);
    return message
      ? `${message.from === you ? "You" : nameOf(message.from)}: ${bodyText(message.body)}`
      : "An earlier message";
  };

  // Seen is what stood on a page someone could look at.
  const isVisible = usePageVisible();
  const seen = isVisible && !hidden && !awayFromLatest ? last : undefined;
  const seenChanged = useRef(onSeen);
  seenChanged.current = onSeen;
  useEffect(() => {
    if (!seen) return;
    api.markRoomSeen({ roomId: room.id, messageId: seen }).then(
      () => seenChanged.current?.(),
      // The next message, or the next visit, marks it again.
      () => undefined,
    );
  }, [api, room.id, seen]);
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
              isBrain={message.from === brain}
              fileUrl={api.roomFileUrl(room.id, message.id)}
              answers={message.replyTo && quoteOf(message.replyTo)}
              onAnswer={() => setAnswering(message.id)}
            />
          ))}
          {outgoing.map(({ sendId, text, state, replyTo }) => (
            <article
              key={sendId}
              className={chatClass("", chatLayout.turn, chatLayout.userTurn)}
            >
              {replyTo && <Quote text={quoteOf(replyTo)} />}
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
      <RoomComposer
        room={room}
        answering={answering && quoteOf(answering)}
        onStopAnswering={() => setAnswering(undefined)}
        onSend={(text, files) => {
          files.forEach((file) => open.send({ text: file.name, file }));
          if (!text) return;
          const answered = messages?.find(({ id }) => id === answering)?.from;
          const mentions = new Set(mentionedIn(text, room.people));
          // Whoever is answered hears of it, the brain included.
          if (answered && answered !== you) mentions.add(answered);
          open.send({
            text,
            ...(mentions.size > 0 && { mentions: [...mentions] }),
            ...(answering && { replyTo: answering }),
          });
          setAnswering(undefined);
        }}
      />
    </>
  );
}

function RoomMessage(props: {
  message: RoomMessageView;
  name: string;
  own: boolean;
  /** The brain writes its answer in parts, which is no edit to people. */
  isBrain: boolean;
  /** Where its file is, if it has one. */
  fileUrl: string;
  /** What it answers, in short. */
  answers: string | undefined;
  onAnswer: () => void;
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
        {!props.own && body.kind !== "removed" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Reply to ${props.name}`}
            onClick={props.onAnswer}
          >
            Reply
          </Button>
        )}
      </header>
      {props.answers && <Quote text={props.answers} />}
      {body.kind === "file" ? (
        <RoomFileView file={body} url={props.fileUrl} />
      ) : (
        <p
          className={chatClass(
            "",
            chatLayout.paragraph,
            body.kind !== "text" && chatLayout.sessionNote,
          )}
        >
          {bodyText(body)}
          {body.kind === "text" && body.edited && !props.isBrain && " (edited)"}
        </p>
      )}
    </article>
  );
}

/** An image in place, anything else to download. */
function RoomFileView({
  file,
  url,
}: {
  file: Extract<RoomMessageView["body"], { kind: "file" }>;
  url: string;
}): ReactElement {
  const { name, mediaType = "", bytes } = file;
  const [isBroken, setBroken] = useState(false);
  if (bytes !== undefined && bytes > ROOM_FILE_MAX_BYTES) {
    return (
      <p className={chatClass("", chatLayout.paragraph)}>
        {name}{" "}
        <small className={chatClass("", chatLayout.sessionNote)}>
          Too large to open here. Open it in your Matrix app.
        </small>
      </p>
    );
  }
  if (ROOM_IMAGE_TYPES.includes(mediaType) && !isBroken) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={name}
          loading="lazy"
          className={chatClass("", chatLayout.attachmentPreview)}
          onError={() => setBroken(true)}
        />
      </a>
    );
  }
  return (
    <p className={chatClass("", chatLayout.paragraph)}>
      <a
        href={url}
        download={name}
        className={chatClass("", chatLayout.expandPreview)}
      >
        {name}
      </a>{" "}
      {bytes !== undefined && (
        <small className={chatClass("", chatLayout.sessionNote)}>
          {fileSize(bytes)}
        </small>
      )}
    </p>
  );
}

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const QUOTE_LENGTH = 140;

function Quote({ text }: { text: string }): ReactElement {
  const line = text.replace(/\s+/g, " ");
  return (
    <small className={chatClass("studio-room-quote", chatLayout.excerpt)}>
      ↪ {line.length > QUOTE_LENGTH ? `${line.slice(0, QUOTE_LENGTH)}…` : line}
    </small>
  );
}

function usePageVisible(): boolean {
  const [isVisible, setVisible] = useState(
    () => document.visibilityState === "visible",
  );
  useEffect(() => {
    const look = (): void => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", look);
    return (): void => document.removeEventListener("visibilitychange", look);
  }, []);
  return isVisible;
}

function bodyText(body: RoomMessageView["body"]): string {
  switch (body.kind) {
    case "text":
      return body.text;
    case "file":
      return body.name;
    case "removed":
      return "This message was removed.";
    case "unreadable":
      return "This message cannot be read here yet.";
  }
}

function RoomComposer(props: {
  room: Room;
  /** What the message answers, in short. */
  answering: string | undefined;
  onStopAnswering: () => void;
  /** Without text, only the files are sent. */
  onSend: (text: RoomDraft["text"], files: File[]) => void;
}): ReactElement {
  const { id, name, people } = props.room;
  const [text, setText] = useState(() => drafts.get(id) ?? "");
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [suggested, setSuggested] = useState<RoomPerson[]>([]);
  const [chosen, setChosen] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [tooLarge, setTooLarge] = useState<string[]>([]);
  const attach = (added: File[]): void => {
    const fits = ({ size }: File): boolean => size <= ROOM_FILE_MAX_BYTES;
    setFiles((waiting) => [...waiting, ...added.filter(fits)]);
    setTooLarge(added.filter((file) => !fits(file)).map((file) => file.name));
  };
  useEffect(() => {
    if (props.answering) field.current?.focus();
  }, [props.answering]);
  const suggest = (value: string, cursor: number): void => {
    setSuggested(mentionSuggestions(value, cursor, people));
    setChosen(0);
  };
  const pick = (person: RoomPerson): void => {
    const cursor = field.current?.selectionStart ?? text.length;
    const next = completeMention(text, cursor, person.name);
    // At once, or what is typed next lands in the wrong place.
    flushSync(() => {
      change(next.text);
      setSuggested([]);
    });
    field.current?.focus();
    field.current?.setSelectionRange(next.cursor, next.cursor);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    // Enter that picks a character in an input method sends nothing.
    if (event.nativeEvent.isComposing) return;
    const person = suggested[chosen];
    if (person) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setChosen((chosen + step + suggested.length) % suggested.length);
        return;
      }
      if (event.key === "Escape") {
        setSuggested([]);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(person);
        return;
      }
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    form.current?.requestSubmit();
  };
  const change = (value: string): void => {
    setText(value);
    drafts.set(id, value);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!text.trim() && files.length === 0) return;
    props.onSend(text.trim(), files);
    change("");
    setFiles([]);
    setTooLarge([]);
    setSuggested([]);
  };
  return (
    <div className={chatClass("", chatLayout.composer)}>
      {suggested.length > 0 && (
        <div
          id="room-people"
          role="listbox"
          aria-label="People to mention"
          className={chatClass("", chatLayout.actions)}
        >
          {suggested.map((person, index) => (
            <Button
              key={person.id}
              id={`room-person-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              size="sm"
              variant={index === chosen ? "default" : "secondary"}
              aria-selected={index === chosen}
              // Keeps the cursor in the message.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(person)}
            >
              @{person.name}
            </Button>
          ))}
        </div>
      )}
      {props.answering && (
        <div className={chatClass("", chatLayout.actions)}>
          <Quote text={props.answering} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onStopAnswering}
          >
            Don’t reply
          </Button>
        </div>
      )}
      {files.length > 0 && (
        <div className={chatClass("", chatLayout.actions)}>
          {files.map((file, index) => (
            <Button
              key={index}
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Remove ${file.name}`}
              onClick={() => setFiles(files.filter((one) => one !== file))}
            >
              {file.name} ×
            </Button>
          ))}
        </div>
      )}
      {tooLarge.length > 0 && (
        <p role="alert" className={chatClass("", chatLayout.error)}>
          {tooLarge.join(", ")}: too large. The limit is{" "}
          {ROOM_FILE_MAX_BYTES / 1024 / 1024} MB.
        </p>
      )}
      <form
        ref={form}
        onSubmit={submit}
        className={chatClass("", chatLayout.form, chatLayout.phoneForm)}
      >
        <label
          className={chatClass(
            "",
            chatLayout.attachButton,
            chatLayout.attachIcon,
          )}
          title="Attach files"
        >
          <StudioPhoneIcon name="create" />
          <input
            className={chatClass("", chatLayout.uploadInput)}
            aria-label="Attach files"
            type="file"
            multiple
            onChange={({ currentTarget }) => {
              attach([...(currentTarget.files ?? [])]);
              currentTarget.value = "";
            }}
          />
        </label>
        <textarea
          ref={field}
          aria-label={`Message ${name}`}
          aria-autocomplete="list"
          {...(suggested.length > 0 && {
            "aria-controls": "room-people",
            "aria-activedescendant": `room-person-${chosen}`,
          })}
          placeholder={`Message ${name}`}
          value={text}
          maxLength={ROOM_MESSAGE_MAX_LENGTH}
          rows={1}
          className={chatClass("", chatLayout.input)}
          onChange={({ target }) => {
            change(target.value);
            suggest(target.value, target.selectionStart);
          }}
          onBlur={() => setSuggested([])}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const pasted = [...event.clipboardData.files];
            if (pasted.length === 0) return;
            event.preventDefault();
            attach(pasted);
          }}
        />
        <Button
          type="submit"
          size="icon"
          variant="ghost"
          xstyle={chatLayout.phoneSend}
          aria-label="Send message"
          disabled={!text.trim() && files.length === 0}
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
      {props.rooms.map(({ id, name, people, unread = 0 }) => {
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
              {unread > 0 && !active && (
                <small
                  className={chatClass(
                    "studio-room-unread",
                    chatLayout.sessionNote,
                    chatLayout.reviewFlag,
                  )}
                >
                  {unread === 1 ? "1 new message" : `${unread} new messages`}
                </small>
              )}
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
