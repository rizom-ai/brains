/** @jsxImportSource react */
import {
  DOOR_PLATFORM_NAMES,
  type Room,
  type RoomPerson,
} from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { PeoplePicker } from "./people-picker";
import { RoomDoor, useRoomDoors } from "./room-door";
import { Face } from "./room-face";
import { Part } from "./room-part";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** Who is in the conversation, what that means, and who can be brought in. */
export function RoomPeople(props: {
  room: Room;
  /** The others on the team. */
  team: RoomPerson[];
  /** Those of them who can come in: all, but in a room about an entry. */
  allowed: RoomPerson[];
  isAdmin: boolean;
  /** Who reads the room changed. */
  onChanged: () => Promise<unknown>;
  onAdd: (people: string[]) => Promise<void>;
  onLeave: () => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { room, team, allowed } = props;
  const [chosen, setChosen] = useState<string[]>();
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  const isWorking = state === "working";
  const doors = useRoomDoors(room, props.isAdmin);
  const missing = allowed.filter(
    ({ id }) => !room.people.some((person) => person.id === id),
  );
  // People from outside choose their own name, which may be a colleague's.
  const noteOf = ({ id, is }: RoomPerson): string | undefined => {
    const writes =
      doors?.door?.state === "open" &&
      doors.door.people.some(({ linkedTo }) => linkedTo === id) &&
      `also writes from ${DOOR_PLATFORM_NAMES[doors.door.platform]}`;
    if (is === "brain") return "The brain";
    if (is) return writes ? `You, ${writes}` : "You";
    if (!team.some((person) => person.id === id))
      return `Not on this team, ${id}`;
    return writes ? `On the team, ${writes}` : undefined;
  };
  const attempt = async (work: () => Promise<void>): Promise<void> => {
    setState("working");
    try {
      await work();
      setState("idle");
      setChosen(undefined);
    } catch {
      // The brain's log has the reason; here they can try it again.
      setState("failed");
    }
  };
  const isOwn = room.kind === "room" && room.access === "ready";
  return (
    <aside
      className={chatClass("studio-room-people", roomStyles.aside)}
      aria-label="Who is here"
    >
      <div className={chatClass("", roomStyles.asideHead)}>
        <h2 className={chatClass("", roomStyles.asideTitle)}>Who is here</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close who is here"
          onClick={props.onClose}
        >
          ×
        </Button>
      </div>
      <p className={chatClass("", roomStyles.asideText)}>{meaning(room)}</p>
      {[
        ...room.people.filter(({ is }) => is !== "brain"),
        ...room.people.filter(({ is }) => is === "brain"),
      ].map((person) => (
        <div key={person.id} className={chatClass("", roomStyles.person)}>
          <Face person={person} />
          <span className={chatClass("", roomStyles.rowCopy)}>
            {person.name}
            {noteOf(person) && (
              <small className={chatClass("", chatLayout.sessionNote)}>
                {noteOf(person)}
              </small>
            )}
          </span>
        </div>
      ))}
      {room.kind === "team" && (
        <Part
          title="Who gets in"
          text="It follows the People page, so nobody is added or removed by hand."
        />
      )}
      {room.kind === "group" && (
        <Part
          title="Who gets in"
          text={`Whoever is in the group ${room.name} is in this room. An admin keeps the group under Administration.`}
        />
      )}
      <RoomDoor room={room} doors={doors} onChanged={props.onChanged} />
      {state === "failed" && (
        <p role="alert" className={chatClass("", chatLayout.error)}>
          This did not work. Try it again.
        </p>
      )}
      {isOwn && missing.length > 0 && (
        <>
          <Part
            title="Someone new"
            text={`They read from the moment they come in, and nothing from before.${room.about ? " Only people who can read the entry can come in." : ""}`}
          />
          {chosen && (
            <PeoplePicker
              people={missing}
              chosen={chosen}
              onChange={setChosen}
            />
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isWorking || chosen?.length === 0}
            onClick={() =>
              chosen ? void attempt(() => props.onAdd(chosen)) : setChosen([])
            }
          >
            {chosen ? "Add to the room" : "Add people"}
          </Button>
        </>
      )}
      {isOwn && (
        <>
          <Part
            title="Leaving"
            text="You can come back when somebody adds you again."
          />
          <Button
            type="button"
            variant="outline"
            disabled={isWorking}
            onClick={() =>
              confirming ? void attempt(props.onLeave) : setConfirming(true)
            }
          >
            {confirming ? "Yes, leave this room" : "Leave room"}
          </Button>
        </>
      )}
    </aside>
  );
}

function meaning({ kind, people }: Room): string {
  if (kind === "person") return "Only the two of you read this.";
  if (kind === "brain") return "Only you read this chat.";
  return people.some(({ is }) => is === "brain")
    ? "The brain answers here with what all of you may see. Ask it alone for the rest."
    : "The brain is not in this room, and remembers nothing from it.";
}
