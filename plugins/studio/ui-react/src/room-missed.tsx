/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { ROOM_WINDOW, type Room } from "@brains/contracts";
import { Button, useAction } from "@brains/app-ui-react";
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
  const [isClosed, setClosed] = useState(false);
  /** Offered while it rests, and done with what the brain told. */
  const telling = useAction<RoomMissedAnswer, string>();
  const tell = (): void => {
    const failed = "The brain could not answer just now.";
    void telling.run(
      async () => {
        const controller = new AbortController();
        asked.current = controller;
        const answer = await api.rooms.missedInRoom(
          { roomId: room.id, after: news.after },
          controller.signal,
        );
        return !answer.isAll && answer.count === 0
          ? { failed }
          : { done: answer };
      },
      { failed },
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
  if (!isTellable || isClosed) return null;
  if (!isAsked && news.count < WORTH_TELLING) return null;
  const close = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label="Close what you missed"
      onClick={() => {
        asked.current?.abort();
        setClosed(true);
        onClose?.();
      }}
    >
      ×
    </Button>
  );
  if (telling.state.kind !== "done")
    return (
      <div className={chatClass("studio-room-missed", roomStyles.missed)}>
        <StudioStatus
          className={chatClass("", roomStyles.missedText)}
          tone={telling.running ? "busy" : telling.failure ? "error" : "info"}
        >
          {telling.running
            ? "Reading what you missed…"
            : (telling.failure ??
              `${news.count >= ROOM_WINDOW ? `${ROOM_WINDOW} or more` : news.count} new messages since you were here.`)}
        </StudioStatus>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={telling.running}
          onClick={tell}
        >
          {telling.failure ? "Try again" : "What did I miss?"}
        </Button>
        {close}
      </div>
    );
  const answer = telling.state.said;
  return (
    <section
      aria-label="What you missed"
      className={chatClass("studio-room-missed", roomStyles.missed)}
    >
      <div className={chatClass("", roomStyles.missedText)}>
        <strong>
          {news.count ? "While you were away" : "Recent discussion"}
        </strong>
        {answer.points.length > 0 ? (
          <ul className={chatClass("", roomStyles.missedPoints)}>
            {answer.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        ) : (
          <p className={chatClass("", roomStyles.missedPoints)}>
            {answer.isAll
              ? "Nothing that needs you."
              : "Nothing stood out in the messages I could read."}
          </p>
        )}
        <small>
          Only you see this. Made from {answer.isAll ? "the " : ""}
          {answer.count} {news.count ? "new" : "recent"}{" "}
          {answer.count === 1 ? "message" : "messages"}.
          {!answer.isAll && " Some messages were left out."}
        </small>
      </div>
      {close}
    </section>
  );
}
