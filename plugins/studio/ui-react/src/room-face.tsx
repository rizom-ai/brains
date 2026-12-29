/** @jsxImportSource react */
import type { Room, RoomPerson } from "@brains/contracts";
import type { ReactElement } from "react";
import { initials } from "./account/account-format";
import { toneOf } from "./room-words";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

const isBrain = ({ is }: RoomPerson): boolean =>
  is === "brain" || is === "their-brain";

const TONES = [
  roomStyles.tone0,
  roomStyles.tone1,
  roomStyles.tone2,
  roomStyles.tone3,
  roomStyles.tone4,
  roomStyles.tone5,
];

/** Beside a name, which says who it is; so it is not read out. */
export function Face({
  person,
  small = false,
}: {
  person: RoomPerson;
  small?: boolean;
}): ReactElement {
  const letters = initials(person.name);
  return (
    <span
      aria-hidden="true"
      className={chatClass(
        "",
        roomStyles.face,
        ...(isBrain(person)
          ? [
              roomStyles.brainFace,
              ...(person.team ? [roomStyles.theirBrainFace] : []),
            ]
          : [TONES[toneOf(person)] ?? roomStyles.tone0]),
        ...(small ? [roomStyles.small] : []),
      )}
    >
      {small || isBrain(person) ? letters.slice(0, 1) : letters}
    </span>
  );
}

export function SquareFace({ name }: { name: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={chatClass("", roomStyles.face, roomStyles.roomFace)}
    >
      {initials(name).slice(0, 1)}
    </span>
  );
}

/** The other person, the brain, or the room itself. */
export function RoomFace({ room }: { room: Room }): ReactElement {
  const { kind, id, name, people } = room;
  if (kind !== "person" && kind !== "brain") return <SquareFace name={name} />;
  const is = kind === "brain" ? ("brain" as const) : undefined;
  const other = people.find((person) => person.is === is);
  return <Face person={other ?? { id, name, is }} />;
}

const SHOWN = 4;

/** Who is there, at a glance: some people, and always the brain if it is. */
export function Faces({ people }: { people: RoomPerson[] }): ReactElement {
  const brain = people.filter(isBrain);
  const persons = people.filter((one) => !isBrain(one)).slice(0, SHOWN);
  return (
    <span className={chatClass("", roomStyles.faces)}>
      {[...persons, ...brain].map((person) => (
        <Face key={person.id} person={person} small />
      ))}
    </span>
  );
}
