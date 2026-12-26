/** @jsxImportSource react */
import {
  ROOM_FILE_MAX_BYTES,
  ROOM_IMAGE_TYPES,
  ROOM_MESSAGE_MAX_LENGTH,
  type Room,
  type RoomMessageView,
  type RoomPerson,
  type RoomTeam,
} from "@brains/contracts";
import { Button, useFollowTail } from "@brains/app-ui-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  completeMention,
  mentionedIn,
  mentionOf,
  roomAudience,
  roomSuggestions,
  splitMentions,
} from "./room-mentions";
import { brainsAsked, isTheirBrainHere } from "./room-waiting";
import { flushSync } from "react-dom";
import { Face, Faces } from "./room-face";
import { isNotable, roomNote, type RoomNote } from "./room-note";
import { newsOf } from "./room-missed";
import { RoomPeople } from "./room-people";
import { matching, threadOf } from "./room-focus";
import { RoomFilters, RoomMessageActions, type RoomLens } from "./room-lens";
import {
  bodyText,
  channelName,
  firstName,
  othersIn,
  splitQuote,
  teamNames,
  whoReads,
  withQuote,
} from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { usePublishPhoneBar } from "./phone-bar";
import { usePhoneLayout } from "./use-phone-layout";
import { useStudioApi } from "./studio-api-context";
import { RoomActivity } from "./room-activity";
import { invalidateProjectPickup } from "./queries";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { useRoom, type RoomDraft } from "./use-room";

/** Text not sent yet, by room, while Studio stays open. */
const drafts = new Map<string, string>();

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
      about ? api.roomReaders(about) : { people: [], brainReads: true },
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
            <p role="status" className={chatClass("", chatLayout.empty)}>
              {CLOSED[room.access]}
            </p>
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
              const { unreached } = await api.addToRoom({
                roomId: room.id,
                ...added,
              });
              await props.onChanged();
              return unreached;
            }}
            onWithdraw={async (teamId) => {
              await api.withdrawInvitation({ roomId: room.id, teamId });
              await props.onChanged();
            }}
            onLeave={async (withTeam) => {
              await api.leaveRoom({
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

/** Whose brain it is, where there are several. */
function brainNote({ is, team }: RoomPerson, { teams = [] }: Room): string {
  if (teams.length === 0) return "";
  if (is === "brain") return ", your brain";
  const of = teams.find(({ id }) => id === team);
  return is === "their-brain" && of ? `, the brain of ${of.name}` : "";
}

/** A brain among people answers only when it is asked by name. */
function brainsHint(room: Room): string {
  const { people, teams = [] } = room;
  const hints = people.flatMap((person) => {
    const team = teams.find(({ id }) => id === person.team);
    if (person.is !== "their-brain" || !team) return [];
    return [
      isTheirBrainHere(person, room)
        ? ` To ask their brain, write @${mentionOf(person, people, teams)}.`
        : ` ${team.name} has not answered the invitation yet: until then nobody there reads this, and their brain does not answer.`,
    ];
  });
  return hints.join("");
}

/** What someone writing here should know of the brain. */
function brainNotice({ kind, people, about }: Room): ReactElement | null {
  if (about?.entityType === "project" && about.projectPickup)
    return (
      <p className={chatClass("", roomStyles.notice)}>
        The brain remembers this room. Decisions, insights and tasks it picks up
        may be visible to the team outside this room.
      </p>
    );
  if (kind === "brain") {
    return (
      <p className={chatClass("", roomStyles.notice)}>
        This is the same chat you have with the brain in Element. Write in
        either one.
      </p>
    );
  }
  if (people.some(({ is }) => is === "brain")) return null;
  return (
    <p className={chatClass("", roomStyles.notice)}>
      <strong>
        {kind === "person"
          ? "The brain is not here."
          : "This room is without the brain."}
      </strong>{" "}
      Nothing said here is remembered or found in a search. Whoever runs the
      server could still read it.
    </p>
  );
}

const CLOSED: Record<Exclude<Room["access"], "ready" | "over">, string> = {
  starting: "The room is being set up for you. This takes a moment.",
  left: "You left this room.",
  "keys-elsewhere":
    "Another Matrix app holds the keys to your messages, so you can read this room there and not here.",
};

/** What is said in a room, and where to answer. */
export function RoomTalk({
  room,
  messageId,
  hidden,
  onMakeNote,
  onSeen,
  teams = [],
  passage,
  onDropPassage,
  note: noteAbove,
  head,
}: {
  room: Room;
  /** Every team a message can be of. */
  teams?: RoomTeam[] | undefined;
  /** Words from the entry the next message is about. */
  passage?: string | undefined;
  onDropPassage?: (() => void) | undefined;
  /** Just above where one writes. */
  note?: ReactNode;
  messageId: string | undefined;
  hidden: boolean;
  /** The place for the room's tools in its head, where it has one. */
  head?: HTMLElement | null | undefined;
  onMakeNote: ((note: RoomNote) => void) | undefined;
  onSeen: (() => void) | undefined;
}): ReactElement {
  const api = useStudioApi();
  const open = useRoom(api, room.id);
  const [answering, setAnswering] = useState<string>();
  // As it was on opening: reading the room makes nothing in it new.
  const [news] = useState(() => newsOf(room));
  /** The messages picked for a note, while someone is picking. */
  const [picked, setPicked] = useState<ReadonlySet<string>>();
  const { messages, outgoing } = open;
  const [lens, view] = useState<RoomLens>({ kind: "room" });
  const thread = lens.kind === "thread" ? lens.root : undefined;
  const changeLens = (next: RoomLens): void => {
    if (open.scanning) open.stopScan();
    setAnswering(undefined);
    setPicked(undefined);
    view(next);
  };
  const marked = new Map<string, typeof open.marks>();
  for (const mark of open.marks)
    if (mark.on) {
      const list = marked.get(mark.target) ?? [];
      list.push(mark);
      marked.set(mark.target, list);
    }
  const counts = new Map<string, number>();
  for (const m of messages ?? [])
    if (m.thread) counts.set(m.thread, (counts.get(m.thread) ?? 0) + 1);
  const roots = new Set(messages?.map((m) => m.id));
  const shown =
    messages &&
    (lens.kind === "thread"
      ? threadOf(messages, lens.root)
      : lens.kind === "search"
        ? matching(messages, room, lens.query)
        : lens.kind === "pins"
          ? messages.filter(
              (m) =>
                (m.body.kind === "text" || m.body.kind === "file") &&
                marked.get(m.id)?.some((mark) => mark.symbol === "pin"),
            )
          : messages.filter(
              (m) => !m.thread || !roots.has(m.thread) || m.id === messageId,
            ));
  const last = messages?.at(-1)?.id;
  const { ref, onScroll, awayFromLatest, jumpToLatest } = useFollowTail({
    resetKey: room.id,
    contentKey: `${last}:${messages?.length}:${outgoing.length}`,
  });
  const personOf = (id: string): RoomPerson =>
    room.people.find((person) => person.id === id) ?? {
      id,
      name: id.replace(/^@/, "").split(":")[0] ?? id,
    };
  const senderOf = ({ from, name }: RoomMessageView): RoomPerson =>
    name ? { id: from, name } : personOf(from);
  const you = room.people.find(({ is }) => is === "you")?.id;
  const isOver = room.access === "over";
  // Also of who left: an id ends in the server of the team it is of.
  const teamOf = ({ id, team }: RoomPerson): string | undefined =>
    [...(room.teams ?? []), ...teams].find(
      (one) => one.id === team || id.endsWith(`:${one.id}`),
    )?.name;
  const quoteOf = (id: string): string => {
    const message = messages?.find((one) => one.id === id);
    return message
      ? `${message.from === you ? "You" : senderOf(message).name}: ${bodyText(message.body)}`
      : "An earlier message";
  };

  // A link to a message leads there, however far back it is.
  const sought = useRef(messageId);
  const isSoughtHere = messages?.some(({ id }) => id === messageId) ?? false;
  const { hasOlder, readingOlder, readOlder, away } = open;
  useEffect(() => {
    if (sought.current === undefined || !messages) return;
    if (isSoughtHere) {
      sought.current = undefined;
      ref.current
        ?.querySelector("[data-sought]")
        ?.scrollIntoView({ block: "center" });
    } else if (hasOlder && !readingOlder && !away && !open.incomplete)
      readOlder();
  }, [
    messages,
    isSoughtHere,
    hasOlder,
    readingOlder,
    readOlder,
    away,
    ref,
    open.incomplete,
  ]);

  const note =
    picked &&
    roomNote(
      room,
      messages?.filter(({ id }) => picked.has(id)) ?? [],
      senderOf,
    );

  // Seen is what stood on a page someone could look at.
  const isVisible = usePageVisible();
  const seen =
    isVisible &&
    !hidden &&
    !awayFromLatest &&
    (lens.kind === "room" || lens.kind === "thread") &&
    shown?.at(-1)?.id === last
      ? last
      : undefined;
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
      <RoomFilters
        news={news}
        head={head}
        room={room}
        lens={lens}
        change={changeLens}
        older={hasOlder}
        history={open}
        count={shown?.length ?? 0}
      />
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        role="log"
        aria-label="Messages"
        className={chatClass("studio-room-messages", chatLayout.threadScroll)}
      >
        <div className={chatClass("", chatLayout.manuscript)}>
          {open.incomplete && (
            <p role="alert">
              Earlier messages couldn’t be loaded. Results are incomplete.
            </p>
          )}
          {!open.hasOlder && brainNotice(room)}
          {open.hasOlder && !(lens.kind === "search" && lens.query.trim()) && (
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
          {shown?.map((message) => (
            <RoomMessage
              key={message.id}
              message={message}
              room={room}
              actions={
                <RoomMessageActions
                  room={room}
                  message={message}
                  marks={marked.get(message.id) ?? []}
                  accepted={open.acceptedMark}
                  replies={counts.get(message.id) ?? 0}
                  openThread={
                    thread
                      ? undefined
                      : (): void =>
                          changeLens({
                            kind: "thread",
                            root: message.thread ?? message.id,
                          })
                  }
                />
              }
              from={senderOf(message)}
              roomId={room.id}
              teamName={teamOf(senderOf(message))}
              fileUrl={api.roomFileUrl(room.id, message.id)}
              answers={message.replyTo && quoteOf(message.replyTo)}
              isFirstNew={message.id === news?.first}
              isSought={message.id === messageId}
              isPicked={picked?.has(message.id)}
              onPick={
                onMakeNote && isNotable(message)
                  ? (): void => setPicked(toggled(picked, message.id))
                  : undefined
              }
              onAnswer={
                isOver || lens.kind === "search" || lens.kind === "pins"
                  ? undefined
                  : (): void => setAnswering(message.id)
              }
            />
          ))}
          {outgoing
            .filter(
              (item) =>
                item.thread === thread ||
                (lens.kind === "room" && item.state === "failed"),
            )
            .map(({ sendId, text, state, replyTo }) => (
              <article
                key={sendId}
                className={chatClass("", chatLayout.turn, roomStyles.message)}
              >
                <Face person={personOf(you ?? "")} />
                <div className={chatClass("", roomStyles.messageBody)}>
                  <span className={chatClass("", chatLayout.speaker)}>You</span>
                  {replyTo && <Quote text={quoteOf(replyTo)} />}
                  <Words text={text} />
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
                </div>
              </article>
            ))}
          {!isOver && messages && <Waiting room={room} messages={messages} />}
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
      {messageId && messages && !isSoughtHere && !hasOlder && (
        <p role="status" className={chatClass("", chatLayout.sessionNote)}>
          The message this link leads to is not here for you.
        </p>
      )}
      {picked && onMakeNote && (
        <div
          role="group"
          aria-label="Make a note"
          className={chatClass("", roomStyles.picking)}
        >
          <p className={chatClass("", roomStyles.pickingText)}>
            <strong>
              {picked.size} {picked.size === 1 ? "message" : "messages"}
            </strong>{" "}
            {room.kind === "team"
              ? "The team can read the note once you save it."
              : room.kind === "group"
                ? "Only this group can read and edit the note once you save it."
                : "Check who can read the note before you save it."}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPicked(undefined)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!note}
            onClick={() => note && onMakeNote(note)}
          >
            Make a note
          </Button>
        </div>
      )}
      {noteAbove}
      {room.door && (
        <p className={chatClass("studio-room-sees", roomStyles.sees)}>
          People in {channelName(room.door)} see this too.
        </p>
      )}
      {isOver ? (
        <p
          className={chatClass(
            "studio-room-sees",
            roomStyles.sees,
            roomStyles.last,
          )}
        >
          Your team can read this until where it left.
        </p>
      ) : (
        <>
          {room.teams && (
            <p className={chatClass("studio-room-sees", roomStyles.sees)}>
              {room.people.some(
                ({ is, team }) => team && is !== "their-brain",
              ) && `People from ${teamNames(room)} see this too.`}
              {brainsHint(room)}
            </p>
          )}
          <RoomComposer
            room={room}
            thread={thread}
            browsing={lens.kind === "pins" || lens.kind === "search"}
            visible={isVisible && !hidden}
            seen={seen}
            passage={passage}
            onDropPassage={onDropPassage}
            answering={answering && quoteOf(answering)}
            onStopAnswering={() => setAnswering(undefined)}
            onSend={(written, files) => {
              files.forEach((file) => open.send({ text: file.name, file }));
              if (!written) return;
              const text = passage ? withQuote(passage, written) : written;
              const answered = messages?.find(
                ({ id }) => id === answering,
              )?.from;
              const mentions = new Set(
                mentionedIn(written, room.people, room.teams),
              );
              // Whoever is answered hears of it, the brain included.
              if (answered && answered !== you) mentions.add(answered);
              const audience = roomAudience(room, written);
              open.send({
                text,
                ...(thread && { thread }),
                ...(audience && { audience }),
                ...(mentions.size > 0 && { mentions: [...mentions] }),
                ...(answering && { replyTo: answering }),
              });
              setAnswering(undefined);
              if (passage) onDropPassage?.();
            }}
          />
        </>
      )}
    </>
  );
}

function toggled(
  picked: ReadonlySet<string> | undefined,
  id: string,
): ReadonlySet<string> | undefined {
  const next = new Set(picked);
  if (!next.delete(id)) next.add(id);
  return next.size > 0 ? next : undefined;
}

function RoomMessage(props: {
  message: RoomMessageView;
  actions: ReactNode;
  room: Room;
  from: RoomPerson;
  /** Of another team: what it is called. */
  teamName: string | undefined;
  /** Where its file is, if it has one. */
  roomId: string;
  fileUrl: string;
  /** What it answers, in short. */
  answers: string | undefined;
  /** Whether everything from here on was new when they came. */
  isFirstNew: boolean;
  /** Whether a link led here. */
  isSought: boolean;
  /** Undefined while nobody is picking messages. */
  isPicked: boolean | undefined;
  /** Puts it in a note, or takes it out. */
  onPick: (() => void) | undefined;
  onAnswer: (() => void) | undefined;
}): ReactElement {
  const { from } = props;
  const isOwn = from.is === "you";
  const { body, sentAt } = props.message;
  const at = new Date(sentAt);
  const isToday = at.toDateString() === new Date().toDateString();
  const line = props.isFirstNew && (
    <p className={chatClass("studio-room-new", roomStyles.newLine)}>New</p>
  );
  return (
    <>
      {line}
      {body.kind === "note" ? (
        <p className={chatClass("studio-room-event", roomStyles.event)}>
          {isOwn ? "You" : from.name} {body.text}
        </p>
      ) : (
        <article
          className={chatClass(
            "studio-room-message",
            chatLayout.turn,
            roomStyles.message,
            (props.isSought || props.isPicked) && roomStyles.marked,
          )}
          data-sought={props.isSought || undefined}
        >
          <Face person={from} />
          <div className={chatClass("", roomStyles.messageBody)}>
            <header className={chatClass("", chatLayout.speaker)}>
              {isOwn ? "You" : from.name}
              <time
                dateTime={at.toISOString()}
                className={chatClass("", chatLayout.timestamp)}
              >
                {at.toLocaleString(undefined, {
                  ...(!isToday && { dateStyle: "medium" }),
                  timeStyle: "short",
                })}
              </time>
              {(props.message.via ?? props.teamName) && (
                <span className={chatClass("studio-room-via", roomStyles.via)}>
                  {props.message.via ?? props.teamName}
                </span>
              )}
              {!isOwn && props.onAnswer && body.kind !== "removed" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  xstyle={roomStyles.reply}
                  aria-label={`Reply to ${from.name}`}
                  onClick={props.onAnswer}
                >
                  Reply
                </Button>
              )}
              {props.onPick && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  xstyle={roomStyles.reply}
                  aria-pressed={props.isPicked === true}
                  aria-label={`Note what ${isOwn ? "you" : from.name} said`}
                  onClick={props.onPick}
                >
                  {props.isPicked ? "✓ Noted" : "Note"}
                </Button>
              )}
            </header>
            {props.answers && <Quote text={props.answers} />}
            {props.message.pickup && body.kind === "text" ? (
              <PickupNotice
                roomId={props.roomId}
                message={props.message}
                receipt={props.message.pickup}
              />
            ) : body.kind === "file" ? (
              <RoomFileView file={body} url={props.fileUrl} />
            ) : body.kind === "text" ? (
              <Words
                text={body.text}
                room={props.room}
                // The brain writes its answer in parts, which is no edit to people.
                isEdited={
                  body.edited === true &&
                  from.is !== "brain" &&
                  from.is !== "their-brain"
                }
              />
            ) : (
              <p
                className={chatClass(
                  "",
                  chatLayout.paragraph,
                  chatLayout.sessionNote,
                )}
              >
                {bodyText(body)}
              </p>
            )}
            {(body.kind === "text" || body.kind === "file") && props.actions}
          </div>
        </article>
      )}
    </>
  );
}

function PickupNotice({
  roomId,
  message,
  receipt,
}: {
  roomId: string;
  message: RoomMessageView;
  receipt: NonNullable<RoomMessageView["pickup"]>;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const [changed, setChanged] = useState<typeof receipt>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const notice =
    changed && changed.actions.length < receipt.actions.length
      ? changed
      : receipt;
  useEffect(() => {
    void invalidateProjectPickup(cache);
  }, [cache, message.id, notice.actions.length]);
  return (
    <div>
      <strong>{notice.title}</strong>
      <div role="status">
        {notice.lines.map((line, i) => (
          <Words key={i} text={line} />
        ))}
      </div>
      {notice.actions.map((action) => (
        <Button
          key={action.value}
          disabled={pending || failed}
          size="sm"
          variant="outline"
          onClick={async () => {
            if (pending || failed) return;
            setPending(true);
            try {
              setChanged(
                await api.undoRoomPickup(
                  roomId,
                  message.id,
                  action.value,
                  message.pickupBefore,
                ),
              );
            } catch {
              // A lost response can mean Undo already ran. Require a fresh read rather than replaying it.
              setFailed(true);
            } finally {
              setPending(false);
            }
          }}
        >
          {action.label}
        </Button>
      ))}
      {failed && (
        <p role="alert">
          Couldn’t confirm Undo. Reopen the room to check the notice.
        </p>
      )}
    </div>
  );
}

/** Who was asked and is working on it, or it looks as if nothing happens. */
function Waiting(props: {
  room: Room;
  messages: RoomMessageView[];
}): ReactElement | null {
  const [now, setNow] = useState(Date.now);
  const { brains, until } = brainsAsked(
    props.room,
    props.messages,
    Math.max(now, props.messages.at(-1)?.sentAt ?? 0),
  );
  useEffect(() => {
    if (until === 0) return;
    const over = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, until - Date.now()) + 50,
    );
    return (): void => clearTimeout(over);
  }, [until]);
  if (brains.length === 0) return null;
  return (
    <p
      role="status"
      className={chatClass("studio-room-waiting", roomStyles.event)}
    >
      Waiting for {brains.map(({ name }) => name).join(" and ")}…
    </p>
  );
}

/** What someone wrote, under the passage they wrote it about. */
function Words(props: {
  text: string;
  isEdited?: boolean;
  /** Whose names to show as mentions. */
  room?: Room | undefined;
}): ReactElement {
  const { room } = props;
  const { quote, rest } = splitQuote(props.text);
  return (
    <>
      {quote && (
        <blockquote
          className={chatClass("studio-room-passage", roomStyles.passage)}
        >
          {quote}
        </blockquote>
      )}
      {(rest || props.isEdited) && (
        <p className={chatClass("", chatLayout.paragraph)}>
          {room
            ? splitMentions(rest, room).map((piece, index) =>
                index % 2 === 1 ? (
                  <strong
                    key={index}
                    className={chatClass(
                      "studio-room-mention",
                      roomStyles.mention,
                    )}
                  >
                    {piece}
                  </strong>
                ) : (
                  piece
                ),
              )
            : rest}
          {props.isEdited && " (edited)"}
        </p>
      )}
    </>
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

function RoomComposer(props: {
  room: Room;
  thread: string | undefined;
  browsing: boolean;
  visible: boolean;
  seen: string | undefined;
  /** What the message answers, in short. */
  answering: string | undefined;
  onStopAnswering: () => void;
  /** What of the entry it is about. */
  passage: string | undefined;
  onDropPassage: (() => void) | undefined;
  /** Without text, only the files are sent. */
  onSend: (text: RoomDraft["text"], files: File[]) => void;
}): ReactElement {
  const { id, name, kind } = props.room;
  const prompt = props.thread
    ? "Reply in thread"
    : {
        brain: `Ask ${name}`,
        person: `Message ${firstName(name)}`,
        room: `Message ${props.room.about ? othersIn(props.room) : name}`,
        team: `Message ${name}`,
        group: `Message ${name}`,
      }[kind];
  const draftKey = JSON.stringify([
    id,
    props.room.people.find((p) => p.is === "you")?.id,
    props.thread,
  ]);
  const [draft, setDraft] = useState(() => ({
    key: draftKey,
    text: drafts.get(draftKey) ?? "",
  }));
  const text =
    draft.key === draftKey ? draft.text : (drafts.get(draftKey) ?? "");
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const audience = roomAudience(props.room, text);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const timer = setTimeout(() => setTyping(false), 4000);
    return (): void => clearTimeout(timer);
  }, [text, typing]);
  const [suggested, setSuggested] = useState<RoomPerson[]>([]);
  const [chosen, setChosen] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [tooLarge, setTooLarge] = useState<string[]>([]);
  useEffect(() => {
    setSuggested([]);
    setTyping(false);
  }, [draftKey]);
  const attach = (added: File[]): void => {
    const fits = ({ size }: File): boolean => size <= ROOM_FILE_MAX_BYTES;
    setFiles((waiting) => [...waiting, ...added.filter(fits)]);
    setTooLarge(added.filter((file) => !fits(file)).map((file) => file.name));
  };
  useEffect(() => {
    if (props.answering) field.current?.focus();
  }, [props.answering]);
  const suggest = (value: string, cursor: number): void => {
    setSuggested(roomSuggestions(props.room, value, cursor));
    setChosen(0);
  };
  const pick = (person: RoomPerson): void => {
    const cursor = field.current?.selectionStart ?? text.length;
    const next = completeMention(
      text,
      cursor,
      mentionOf(person, props.room.people, props.room.teams),
    );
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
    setDraft({ key: draftKey, text: value });
    if (value) drafts.set(draftKey, value);
    else drafts.delete(draftKey);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (
      props.browsing ||
      (props.thread && files.length > 0) ||
      (!text.trim() && files.length === 0)
    )
      return;
    setTyping(false);
    props.onSend(text.trim(), files);
    change("");
    setFiles([]);
    setTooLarge([]);
    setSuggested([]);
  };
  return (
    <div hidden={props.browsing} className={chatClass("", chatLayout.composer)}>
      {props.thread && files.length > 0 && (
        <small role="alert">
          Files go to the main room. Remove them to reply here.
        </small>
      )}
      {kind !== "brain" && (
        <RoomActivity
          room={props.room}
          visible={props.visible}
          seen={props.seen}
          typing={typing}
        />
      )}
      {audience && (
        <small role="status">
          {audience === "everyone"
            ? "Mentions everyone in this room, including other teams."
            : "Mentions people sharing active status in this Studio room."}
        </small>
      )}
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
              {brainNote(person, props.room)}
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
      {props.passage && (
        <div className={chatClass("", chatLayout.actions)}>
          <Quote text={props.passage} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onDropPassage}
          >
            Don’t quote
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
          aria-label={prompt}
          aria-autocomplete="list"
          {...(suggested.length > 0 && {
            "aria-controls": "room-people",
            "aria-activedescendant": `room-person-${chosen}`,
          })}
          placeholder={prompt}
          value={text}
          maxLength={
            ROOM_MESSAGE_MAX_LENGTH -
            (props.passage ? withQuote(props.passage, "").length : 0)
          }
          rows={1}
          className={chatClass("", chatLayout.input)}
          onChange={({ target }) => {
            setTyping(Boolean(target.value));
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
          disabled={
            props.browsing ||
            (Boolean(props.thread) && files.length > 0) ||
            (!text.trim() && files.length === 0)
          }
        >
          <span className={chatClass("", chatLayout.sendSurface)}>
            <StudioPhoneIcon name="send" />
          </span>
        </Button>
      </form>
    </div>
  );
}
