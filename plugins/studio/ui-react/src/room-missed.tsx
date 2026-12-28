/** @jsxImportSource react */
import { ROOM_WINDOW, type Room } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { RoomMissedAnswer } from "../../src/room-missed";
import { useStudioApi } from "./studio-api-context";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** What was new in a room when they opened it. */
export interface RoomNews {
  count: number;
  /** How far they had read. */
  after: string | undefined;
  /** The first new message, where that is known. */
  first: string | undefined;
}

/** Fewer are read faster than told. */
const WORTH_TELLING = 5;

export function newsOf(room: Room): RoomNews | undefined {
  const { unread: count = 0, readTo: after, firstNew: first } = room;
  return count > 0 ? { count, after, first } : undefined;
}

/** The offer to tell what they missed, and what the brain told them. */
export function RoomMissed(props: {
  room: Room;
  news: RoomNews;
  /** They asked for it, so it is told at once, however little is new. */
  isAsked?: boolean;
  onClose?: () => void;
}): ReactElement | null {
  const { room, news, isAsked = false, onClose } = props;
  const api = useStudioApi();
  const asked = useRef<AbortController>(null);
  const [state, setState] = useState<
    "offered" | "asking" | "failed" | "closed" | RoomMissedAnswer
  >("offered");
  const tell = (): void => {
    const controller = new AbortController();
    asked.current = controller;
    setState("asking");
    api.rooms
      .missedInRoom({ roomId: room.id, after: news.after }, controller.signal)
      .then(
        (answer) => {
          if (!controller.signal.aborted)
            setState(!answer.isAll && answer.count === 0 ? "failed" : answer);
        },
        () => {
          if (!controller.signal.aborted) setState("failed");
        },
      );
  };
  const start = useRef(isAsked ? tell : undefined);
  useEffect(() => {
    start.current?.();
    return (): void => asked.current?.abort();
  }, []);
  const isTellable =
    room.access === "ready" &&
    room.kind !== "brain" &&
    room.people.some(({ is }) => is === "brain");
  if (!isTellable || state === "closed") return null;
  if (!isAsked && news.count < WORTH_TELLING) return null;
  const close = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label="Close what you missed"
      onClick={() => {
        asked.current?.abort();
        setState("closed");
        onClose?.();
      }}
    >
      ×
    </Button>
  );
  if (typeof state === "string") {
    const said =
      state === "failed"
        ? "The brain could not answer just now."
        : `${news.count >= ROOM_WINDOW ? `${ROOM_WINDOW} or more` : news.count} new messages since you were here.`;
    return (
      <div className={chatClass("studio-room-missed", roomStyles.missed)}>
        <p role="status" className={chatClass("", roomStyles.missedText)}>
          {state === "asking" ? "Reading what you missed…" : said}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={state === "asking"}
          onClick={tell}
        >
          {state === "failed" ? "Try again" : "What did I miss?"}
        </Button>
        {close}
      </div>
    );
  }
  return (
    <section
      aria-label="What you missed"
      className={chatClass("studio-room-missed", roomStyles.missed)}
    >
      <div className={chatClass("", roomStyles.missedText)}>
        <strong>
          {news.count ? "While you were away" : "Recent discussion"}
        </strong>
        {state.points.length > 0 ? (
          <ul className={chatClass("", roomStyles.missedPoints)}>
            {state.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        ) : (
          <p className={chatClass("", roomStyles.missedPoints)}>
            {state.isAll
              ? "Nothing that needs you."
              : "Nothing stood out in the messages I could read."}
          </p>
        )}
        <small>
          Only you see this. Made from {state.isAll ? "the " : ""}
          {state.count} {news.count ? "new" : "recent"}{" "}
          {state.count === 1 ? "message" : "messages"}.
          {!state.isAll && " Some messages were left out."}
        </small>
      </div>
      {close}
    </section>
  );
}
