/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import type { ReviewInput } from "../../src/room-review-contract";
import { RoomAssignment } from "./room-assignment";
import { RoomMissed, type RoomNews } from "./room-missed";
import { DiscussionReview } from "./room-review";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

const SUGGESTIONS: readonly ["missed" | ReviewInput["kind"], string][] = [
  ["missed", "Catch me up"],
  ["decision", "What did we decide?"],
  ["commitments", "Who promised what?"],
  ["meeting", "Take minutes"],
  ["planning", "Draft a plan"],
  ["expertise", "Who could help?"],
  ["retro", "Look back"],
];

/** Whether the brain is there to be asked about it. */
export const canAskIn = (room: Room): boolean =>
  room.access === "ready" &&
  room.kind !== "brain" &&
  room.people.some(({ is }) => is === "brain");

/** The one place to ask the brain about a room without the room seeing it. */
export function AskPrivately({
  room,
  latest,
  news,
  close,
}: {
  room: Room;
  latest: string | undefined;
  news: RoomNews;
  close: () => void;
}): ReactElement {
  const [chosen, choose] = useState<(typeof SUGGESTIONS)[number][0]>();
  const back = (): void => choose(undefined);
  if (chosen === "missed")
    return <RoomMissed room={room} news={news} isAsked onClose={back} />;
  if (chosen)
    return (
      <DiscussionReview
        room={room}
        latest={latest}
        kind={chosen}
        close={back}
      />
    );
  return (
    <section
      aria-label="Ask privately"
      className={chatClass("studio-room-ask", roomStyles.review)}
    >
      <div className={chatClass("", roomStyles.asideHead)}>
        <strong>Ask privately</strong>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close Ask privately"
          onClick={close}
        >
          ×
        </Button>
      </div>
      <small>
        The brain reads the recent messages here. Only you see its answer.
      </small>
      <div className={chatClass("", roomStyles.reviewRow)}>
        {SUGGESTIONS.map(([kind, label]) => (
          <Button
            key={kind}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => choose(kind)}
          >
            {label}
          </Button>
        ))}
      </div>
      <RoomAssignment roomId={room.id} room={room} />
    </section>
  );
}
