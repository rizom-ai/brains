/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  ROOM_MARKS,
  type Room,
  type RoomMarkEvent,
  type RoomMessageView,
} from "@brains/contracts";
import { useState, type ReactElement } from "react";
import { saveRoomFocus, useRoomFocus } from "./room-focus";
import { useStudioApi } from "./studio-api-context";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { RoomMissed, type RoomNews } from "./room-missed";
import type { OpenRoom } from "./use-room";
import { DiscussionReview } from "./room-review";
import type { ReviewInput } from "../../src/room-review-contract";
import { RoomAssignment } from "./room-assignment";

export type RoomLens =
  | { kind: "room" }
  | { kind: "search"; query: string }
  | { kind: "pins" }
  | { kind: "thread"; root: string };

export function RoomFilters({
  room,
  lens,
  change,
  older,
  history,
  count,
  news,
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
}): ReactElement {
  const api = useStudioApi();
  const focus = useRoomFocus(room);
  const [error, fail] = useState(false);
  const [assign, setAssign] = useState(false);
  const [review, setReview] = useState<ReviewInput["kind"]>();
  const brain =
    room.kind !== "brain" &&
    room.access === "ready" &&
    room.people.some((p) => p.is === "brain");
  if (review && brain)
    return (
      <DiscussionReview
        room={room}
        latest={history.messages?.at(-1)?.id}
        kind={review}
        close={() => setReview(undefined)}
      />
    );
  if (assign && brain)
    return (
      <RoomAssignment
        roomId={room.id}
        room={room}
        close={() => setAssign(false)}
      />
    );
  const following = lens.kind === "thread" && focus.follow?.includes(lens.root);
  return (
    <div className={chatClass("", roomStyles.missed)}>
      {lens.kind === "room" ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => change({ kind: "search", query: "" })}
          >
            Search room
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => change({ kind: "pins" })}
          >
            Pins
          </Button>
          {brain && (
            <>
              <RoomMissed
                room={room}
                news={news ?? { count: 0, after: undefined, first: undefined }}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAssign(true)}
              >
                Assignments
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReview("decision")}
              >
                Propose decision
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReview("meeting")}
              >
                Meeting mode
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReview("commitments")}
              >
                Commitments
              </Button>
              <details>
                <summary>Team review</summary>
                {(
                  [
                    ["planning", "Plan together"],
                    ["expertise", "Who could help?"],
                    ["retro", "Retrospective"],
                  ] as const
                ).map(([mode, label]) => (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    key={mode}
                    onClick={() => setReview(mode)}
                  >
                    {label}
                  </Button>
                ))}
              </details>
            </>
          )}
        </>
      ) : (
        <>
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
                  !(await saveRoomFocus(api, room, {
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
            <small role="alert">
              Could not confirm. Refresh to check. Follow up to 50 threads per
              room.
            </small>
          )}
        </>
      )}
    </div>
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
  const [state, setState] = useState<"ready" | "saving" | "uncertain">("ready");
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
          disabled={state === "saving"}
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
            disabled={!canMark || state !== "ready"}
            title={names || label}
            aria-label={label}
            onClick={async () => {
              if (!own || state !== "ready") return;
              const mark = { target: message.id, symbol, on: !mine };
              setState("saving");
              try {
                const id = await api.markInRoom({
                  roomId: room.id,
                  sendId: crypto.randomUUID(),
                  mark,
                });
                accepted({ ...mark, id, from: own });
                setState("ready");
                toggle(false);
              } catch {
                // Matrix may have accepted the mark before the response was lost. Never toggle it again on a guess.
                setState("uncertain");
              }
            }}
          >
            {symbol === "pin" && entries.length && !expanded ? "Pinned" : label}
            {entries.length ? ` ${entries.length}` : ""}
          </Button>
        );
      })}
      {expanded && <small>Visible to everyone in this Studio room.</small>}
      {state === "uncertain" && (
        <small role="alert">
          Could not confirm this change. Reopen the room to check.
        </small>
      )}
    </div>
  );
}
