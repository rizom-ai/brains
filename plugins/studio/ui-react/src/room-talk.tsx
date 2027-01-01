/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import type {
  Room,
  RoomMessageView,
  RoomPerson,
  RoomTeam,
} from "@brains/contracts";
import { Button, useFollowTail } from "@brains/app-ui-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { brainNotice, brainsHint, Waiting } from "./room-brain";
import { RoomComposer } from "./room-composer";
import { Face } from "./room-face";
import { matching, threadOf } from "./room-focus";
import { RoomFilters, RoomMessageActions, type RoomLens } from "./room-lens";
import { mentionedIn, roomAudience } from "./room-mentions";
import { RoomMessage } from "./room-message";
import { Quote, Words } from "./room-message-text";
import { newsOf } from "./room-missed";
import { isNotable, roomNote, type RoomNote } from "./room-note";
import { bodyText, channelName, teamNames, withQuote } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { useStudioApi } from "./studio-api-context";
import { useRoom } from "./use-room";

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
  const you = room.people.find(({ is }) => is === "you")?.id;
  const open = useRoom(api.rooms, room.id, you);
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
    api.rooms.markRoomSeen({ roomId: room.id, messageId: seen }).then(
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
            <StudioStatus tone="error" placement="section">
              Earlier messages couldn’t be loaded. Results are incomplete.
            </StudioStatus>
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
            <StudioStatus tone="busy" placement="section">
              Loading room…
            </StudioStatus>
          )}
          {messages?.length === 0 && outgoing.length === 0 && (
            <StudioStatus placement="section">
              Nothing has been said here yet.
            </StudioStatus>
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
              fileUrl={api.rooms.roomFileUrl(room.id, message.id)}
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
        <StudioStatus tone="error">
          The room cannot be reached. Trying again…
        </StudioStatus>
      )}
      {messageId && messages && !isSoughtHere && !hasOlder && (
        <StudioStatus tone="info">
          The message this link leads to is not here for you.
        </StudioStatus>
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
