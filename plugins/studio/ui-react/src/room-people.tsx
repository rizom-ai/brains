/** @jsxImportSource react */
import {
  DOOR_PLATFORM_NAMES,
  type Room,
  type RoomPerson,
  type RoomTeam,
} from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { PeoplePicker } from "./people-picker";
import { RoomDoor, useRoomDoors } from "./room-door";
import { Face } from "./room-face";
import { RoomAlertSettings } from "./room-alert-settings";
import { RoomRoutines } from "./room-routines";
import { Part } from "./room-part";
import { teamNames } from "./room-words";
import { TeamPicker, unreachedText } from "./team-picker";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** Who is in the conversation, what that means, and who can be brought in. */
export function RoomPeople(props: {
  room: Room;
  /** The others on the team. */
  team: RoomPerson[];
  /** Other teams, who can be invited. */
  teams: RoomTeam[];
  /** Those of them who can come in: all, but in a room about an entry. */
  allowed: RoomPerson[];
  isAdmin: boolean;
  /** Who reads the room changed. */
  onChanged: () => Promise<unknown>;
  /** Answers which teams could not be reached. */
  onAdd: (added: { people: string[]; teams?: string[] }) => Promise<string[]>;
  onLeave: (withTeam: boolean) => Promise<void>;
  onWithdraw: (teamId: string) => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { room, team, allowed } = props;
  const [chosen, setChosen] = useState<string[]>();
  const [invited, setInvited] = useState<string[]>();
  const [unreached, setUnreached] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<"alone" | "team">();
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  const isWorking = state === "working";
  const doors = useRoomDoors(room, props.isAdmin);
  const { teams: here = [] } = room;
  const hasTeams = here.length > 0;
  // Also when their team is no longer one the brain trusts.
  const hasOthers = room.people.some(
    ({ id, is, team: inTeam }) =>
      is !== "you" &&
      is !== "brain" &&
      (inTeam !== undefined || !team.some((one) => one.id === id)),
  );
  const others = props.teams.filter(
    ({ id }) => !here.some((one) => one.id === id),
  );
  const sorted = [
    ...room.people.filter(({ is }) => is !== "brain" && is !== "their-brain"),
    ...room.people.filter(({ is }) => is === "brain" || is === "their-brain"),
  ];
  const missing = allowed.filter(
    ({ id }) => !room.people.some((person) => person.id === id),
  );
  // People from outside choose their own name, which may be a colleague's.
  const noteOf = ({ id, is, team: inTeam }: RoomPerson): string | undefined => {
    const writes =
      doors?.door?.state === "open" &&
      doors.door.people.some(({ linkedTo }) => linkedTo === id) &&
      `also writes from ${DOOR_PLATFORM_NAMES[doors.door.platform]}`;
    if (is === "brain") return hasTeams ? "Your brain" : "The brain";
    if (is === "their-brain") return "Their brain";
    if (inTeam) return `On their team, ${id}`;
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
        <h2 className={chatClass("", roomStyles.asideTitle)}>
          {room.access === "over" ? "Who was here" : "Who is here"}
        </h2>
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
      {room.access === "ready" && <RoomAlertSettings room={room} />}
      <RoomRoutines room={room} />
      {[undefined, ...here].map((group) => {
        const people = sorted.filter(({ team: id }) => id === group?.id);
        return (
          <section
            key={group?.id ?? ""}
            aria-label={group ? group.name : "Your team"}
          >
            {hasTeams && (
              <h3 className={chatClass("", roomStyles.asideHeading)}>
                {group ? group.name : "Your team"}
              </h3>
            )}
            {people.map((person) => (
              <div key={person.id} className={chatClass("", roomStyles.person)}>
                <Face person={person} />
                <span className={chatClass("", roomStyles.rowCopy)}>
                  {person.name}
                  {noteOf(person) && (
                    <small
                      className={chatClass(
                        "",
                        chatLayout.sessionNote,
                        roomStyles.wholeNote,
                      )}
                    >
                      {noteOf(person)}
                    </small>
                  )}
                </span>
              </div>
            ))}
            {group && room.access !== "over" && (
              <p className={chatClass("", roomStyles.asideText)}>
                {people.every(({ is }) => is === "their-brain")
                  ? `Invited. An admin of ${group.name} says who takes part.`
                  : `${group.name} decides who is here for them.`}
              </p>
            )}
            {group &&
              isOwn &&
              people.every(({ is }) => is === "their-brain") && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isWorking}
                  aria-label={`Withdraw the invitation to ${group.name}`}
                  onClick={() => void attempt(() => props.onWithdraw(group.id))}
                >
                  Withdraw invitation
                </Button>
              )}
          </section>
        );
      })}
      {unreached.length > 0 && (
        <p role="alert" className={chatClass("", chatLayout.error)}>
          {unreachedText(props.teams, unreached)}
        </p>
      )}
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
              chosen
                ? void attempt(async () => {
                    await props.onAdd({ people: chosen });
                  })
                : setChosen([])
            }
          >
            {chosen ? "Add to the room" : "Add people"}
          </Button>
        </>
      )}
      {isOwn && !room.about && !room.door && others.length > 0 && (
        <>
          <Part
            title="Another team"
            text="They choose who takes part, and read from the moment they come in. From then on the brain says here only what they may see too."
          />
          {invited && (
            <TeamPicker teams={others} chosen={invited} onChange={setInvited} />
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isWorking || invited?.length === 0}
            onClick={() =>
              invited
                ? void attempt(async () => {
                    setUnreached(
                      await props.onAdd({ people: [], teams: invited }),
                    );
                    setInvited(undefined);
                  })
                : setInvited([])
            }
          >
            {invited ? "Invite them" : "Invite a team"}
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
              confirming === "alone"
                ? void attempt(() => props.onLeave(false))
                : setConfirming("alone")
            }
          >
            {confirming === "alone" ? "Yes, leave this room" : "Leave room"}
          </Button>
        </>
      )}
      {isOwn && hasOthers && props.isAdmin && (
        <>
          <Part
            title="Leaving with your team"
            text={`Everyone of your team and the brain leave. You can all still read what was said until then, and so can ${teamNames(room) || "the others"}. To come back, they have to invite you.`}
          />
          <Button
            type="button"
            variant="outline"
            disabled={isWorking}
            onClick={() =>
              confirming === "team"
                ? void attempt(() => props.onLeave(true))
                : setConfirming("team")
            }
          >
            {confirming === "team"
              ? "Yes, leave with everyone"
              : "Leave with your team"}
          </Button>
        </>
      )}
    </aside>
  );
}

function meaning({ kind, people, access, teams }: Room): string {
  if (access === "over")
    return "Your team left. You can read what was said until then.";
  if (teams?.length)
    return "Each brain answers here with what all teams may see. Ask yours alone for the rest.";
  if (kind === "person") return "Only the two of you read this.";
  if (kind === "brain") return "Only you read this chat.";
  return people.some(({ is }) => is === "brain")
    ? "The brain answers here with what all of you may see. Ask it alone for the rest."
    : "The brain is not in this room, and remembers nothing from it.";
}
