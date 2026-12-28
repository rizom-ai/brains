/** @jsxImportSource react */
import type { Room, RoomMessageView, RoomPerson } from "@brains/contracts";
import { useEffect, useState, type ReactElement } from "react";
import { mentionOf } from "./room-mentions";
import { brainsAsked, isTheirBrainHere } from "./room-waiting";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** Whose brain it is, where there are several. */
export function brainNote(
  { is, team }: RoomPerson,
  { teams = [] }: Room,
): string {
  if (teams.length === 0) return "";
  if (is === "brain") return ", your brain";
  const of = teams.find(({ id }) => id === team);
  return is === "their-brain" && of ? `, the brain of ${of.name}` : "";
}

/** A brain among people answers only when it is asked by name. */
export function brainsHint(room: Room): string {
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
export function brainNotice({
  kind,
  people,
  about,
}: Room): ReactElement | null {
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

/** Who was asked and is working on it, or it looks as if nothing happens. */
export function Waiting(props: {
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
