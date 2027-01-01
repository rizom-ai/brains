/** @jsxImportSource react */
import { Button, useAction } from "@brains/app-ui-react";
import {
  ROOM_MARKS,
  type Room,
  type RoomMarkEvent,
  type RoomMessageView,
} from "@brains/contracts";
import { useState, type ReactElement } from "react";
import { saveRoomFocus, useRoomFocus } from "./room-focus";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { RoomMissed, type RoomNews } from "./room-missed";
import type { OpenRoom } from "./use-room";
import { createPortal } from "react-dom";
import { ASK_HASH } from "./for-you-items";
import { AskPrivately, canAskIn } from "./room-ask";
import { StudioPhoneIcon } from "./studio-phone-icon";

export type RoomLens =
  | { kind: "room" }
  | { kind: "search"; query: string }
  | { kind: "pins" }
  | { kind: "thread"; root: string };

/** Search, pins and asking: beside the room's name, or above its messages where it has no head. */
function RoomTools({
  lens,
  change,
  asking,
  ask,
}: {
  lens: RoomLens;
  change: (next: RoomLens) => void;
  asking: boolean;
  /** Absent where the brain is not there to be asked. */
  ask: (() => void) | undefined;
}): ReactElement {
  const tool = (
    kind: "search" | "pins",
    label: string,
    icon: "search" | "pin",
  ): ReactElement => (
    <Button
      type="button"
      variant={lens.kind === kind ? "secondary" : "ghost"}
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={lens.kind === kind}
      onClick={() =>
        change(
          lens.kind === kind
            ? { kind: "room" }
            : kind === "search"
              ? { kind, query: "" }
              : { kind },
        )
      }
    >
      <StudioPhoneIcon name={icon} size={18} />
    </Button>
  );
  return (
    <>
      {tool("search", "Search this room", "search")}
      {tool("pins", "Pinned messages", "pin")}
      {ask && (
        <Button
          type="button"
          variant={asking ? "secondary" : "outline"}
          size="sm"
          aria-expanded={asking}
          onClick={ask}
        >
          <StudioPhoneIcon name="ask" size={16} />
          Ask privately
        </Button>
      )}
    </>
  );
}

export function RoomFilters({
  room,
  lens,
  change,
  older,
  history,
  count,
  news = { count: 0, after: undefined, first: undefined },
  head,
}: {
  room: Room;
  news: RoomNews | undefined;
  lens: RoomLens;
  change: (next: RoomLens) => void;
  older: boolean;
  history: Pick<
    OpenRoom,
    | "readingOlder"
    | "scanning"
    | "scan"
    | "stopScan"
    | "incomplete"
    | "messages"
  >;
  count: number;
  /** Where the room's head has a place for the tools. */
  head: HTMLElement | null | undefined;
}): ReactElement {
  const api = useStudioApi();
  const focus = useRoomFocus(room);
  const [error, fail] = useState(false);
  const canAsk = canAskIn(room);
  const [asking, setAsking] = useState(
    () => canAsk && window.location.hash === ASK_HASH,
  );
  const following = lens.kind === "thread" && focus.follow?.includes(lens.root);
  const tools = (
    <RoomTools
      lens={lens}
      change={change}
      asking={asking}
      ask={canAsk ? (): void => setAsking(!asking) : undefined}
    />
  );
  return (
    <>
      {head ? (
        createPortal(tools, head)
      ) : (
        <div className={chatClass("", roomStyles.toolRow)}>{tools}</div>
      )}
      {asking && canAsk ? (
        <AskPrivately
          room={room}
          latest={history.messages?.at(-1)?.id}
          news={news}
          close={() => setAsking(false)}
        />
      ) : (
        lens.kind === "room" && <RoomMissed room={room} news={news} />
      )}
      {lens.kind !== "room" && (
        <div className={chatClass("", roomStyles.missed)}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => change({ kind: "room" })}
          >
            Back to room
          </Button>
          <div className={chatClass("", roomStyles.missedText)}>
            {lens.kind === "search" ? (
              <input
                type="search"
                className={chatClass("", chatLayout.input)}
                aria-label="Search room"
                placeholder="Message, person or file"
                value={lens.query}
                onChange={(e) =>
                  change({ kind: "search", query: e.target.value })
                }
              />
            ) : lens.kind === "pins" ? (
              <strong>Room pins</strong>
            ) : (
              <strong>Thread · visible to this room</strong>
            )}
            <small role="status">
              {lens.kind !== "search" && " · "}
              {count} shown
              {history.incomplete
                ? " · incomplete results"
                : older
                  ? " · older messages available"
                  : lens.kind === "search"
                    ? " · end of available history"
                    : ""}
            </small>
            {older && lens.kind === "search" && lens.query.trim() && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={history.readingOlder && !history.scanning}
                onClick={history.scanning ? history.stopScan : history.scan}
              >
                {history.scanning
                  ? "Stop searching"
                  : "Search earlier history (20 pages)"}
              </Button>
            )}
          </div>
          {lens.kind === "thread" && room.access === "ready" && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={Boolean(following)}
              onClick={async () => {
                const ids = focus.follow ?? [];
                if (!following && ids.length >= 50) {
                  fail(true);
                  return;
                }
                fail(
                  !(await saveRoomFocus(api.rooms, room, {
                    ...focus,
                    follow: following
                      ? ids.filter((id) => id !== lens.root)
                      : [...ids, lens.root],
                  })),
                );
              }}
            >
              {following ? "Unfollow" : "Follow thread"}
            </Button>
          )}
          {following && focus.mode === "muted" && <small>Room muted</small>}
          {error && (
            <StudioStatus inline tone="error">
              Could not confirm. Refresh to check. Follow up to 50 threads per
              room.
            </StudioStatus>
          )}
        </div>
      )}
    </>
  );
}

export function RoomMessageActions({
  room,
  message,
  marks,
  accepted,
  openThread,
  replies,
}: {
  room: Room;
  message: RoomMessageView;
  marks: RoomMarkEvent[];
  accepted: (event: RoomMarkEvent) => void;
  openThread: (() => void) | undefined;
  replies: number;
}): ReactElement {
  const api = useStudioApi();
  const [expanded, toggle] = useState(false);
  const marking = useAction();
  const own = room.people.find((p) => p.is === "you")?.id;
  const canMark = room.access === "ready" && !!own;
  return (
    <div className={chatClass("", chatLayout.actions)}>
      {openThread && (
        <Button type="button" size="sm" variant="ghost" onClick={openThread}>
          {message.thread
            ? "View thread"
            : replies
              ? `Thread · ${replies}`
              : "Thread"}
        </Button>
      )}
      {canMark && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={marking.running}
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          React or pin
        </Button>
      )}
      {ROOM_MARKS.map((symbol) => {
        const entries = marks.filter((m) => m.symbol === symbol && m.on);
        if (!entries.length && !expanded) return null;
        const mine = entries.some((m) => m.from === own);
        const label =
          symbol === "pin" ? (mine ? "Remove my pin" : "Pin to room") : symbol;
        const names = entries
          .map(
            (m) =>
              room.people.find((p) => p.id === m.from)?.name ??
              "Former participant",
          )
          .join(", ");
        return (
          <Button
            key={symbol}
            type="button"
            variant={mine ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={mine}
            disabled={!canMark || marking.state.kind !== "resting"}
            title={names || label}
            aria-label={label}
            onClick={async () => {
              if (!own || marking.failure) return;
              const mark = { target: message.id, symbol, on: !mine };
              await marking.run(
                async () => {
                  const id = await api.rooms.markInRoom({
                    roomId: room.id,
                    sendId: crypto.randomUUID(),
                    mark,
                  });
                  accepted({ ...mark, id, from: own });
                  toggle(false);
                },
                {
                  // Matrix may have accepted the mark before the response was lost. Never toggle it again on a guess.
                  failed:
                    "Could not confirm this change. Reopen the room to check.",
                },
              );
            }}
          >
            {symbol === "pin" && entries.length && !expanded ? "Pinned" : label}
            {entries.length ? ` ${entries.length}` : ""}
          </Button>
        );
      })}
      {expanded && <small>Visible to everyone in this Studio room.</small>}
      {marking.failure && (
        <StudioStatus inline tone="error">
          {marking.failure}
        </StudioStatus>
      )}
    </div>
  );
}
