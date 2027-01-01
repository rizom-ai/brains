/** @jsxImportSource react */
import {
  DOOR_PLATFORM_NAMES,
  type DoorPlatform,
  type Room,
  type RoomDoorChange,
  type RoomDoorChanged,
  type RoomDoorsView,
  type RoomPerson,
} from "@brains/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  useAction,
} from "@brains/app-ui-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Choice } from "./people-picker";
import { Face, SquareFace } from "./room-face";
import { Part } from "./room-part";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

const doorsKey = (roomId: string): string[] => ["studio", "room-doors", roomId];

/** What a room is or can be connected to; for an admin who is in it. */
export function useRoomDoors(
  room: Room,
  isAdmin: boolean,
): RoomDoorsView | undefined {
  const api = useStudioApi();
  const canHaveDoor =
    isAdmin &&
    room.access === "ready" &&
    room.about === undefined &&
    room.kind !== "person" &&
    room.kind !== "brain";
  const { data } = useQuery({
    queryKey: doorsKey(room.id),
    queryFn: () => api.rooms.roomDoors(room.id),
    enabled: canHaveDoor,
    // Who writes from there, and who asked something, while someone looks.
    refetchInterval: 15_000,
  });
  return canHaveDoor ? data : undefined;
}

type Door = NonNullable<RoomDoorsView["door"]>;
type Writer = Door["people"][number];

/** The channel of another chat app whose people take part in the room. */
export function RoomDoor(props: {
  room: Room;
  /** Absent for who may not change it, who only sees what is connected. */
  doors: RoomDoorsView | undefined;
  onChanged: () => Promise<unknown>;
}): ReactElement | null {
  const { room, doors, onChanged } = props;
  const api = useStudioApi();
  const queries = useQueryClient();
  const [open, setOpen] = useState<"connect" | "disconnect" | Writer>();
  const [linking, setLinking] = useState<Writer>();
  if (!doors) {
    return room.door ? (
      <Part
        title={`From ${room.door.app}`}
        text={connected(room.door.channel)}
      />
    ) : null;
  }
  const { door, channels, shut } = doors;
  const [first] = channels;
  const apps = door ? [door.platform] : appsOf(channels);
  // A brain that is in no other chat app has nothing to connect.
  if (apps.length === 0) return null;
  const app = apps.map((one) => DOOR_PLATFORM_NAMES[one]).join(" or ");
  const change = async (what: RoomDoorChange): Promise<RoomDoorChanged> => {
    try {
      return await api.rooms.changeRoomDoor({ roomId: room.id, change: what });
    } finally {
      await Promise.all([
        queries.invalidateQueries({ queryKey: doorsKey(room.id) }),
        onChanged(),
      ]);
    }
  };
  // Only the question open now: a change that ends late, after its question
  // was cancelled, leaves one opened since.
  const close = (): void => {
    setOpen((shown) => (shown === open ? undefined : shown));
    setLinking((shown) => (shown === linking ? undefined : shown));
  };
  const taken = new Set(door?.people.map(({ linkedTo }) => linkedTo));
  const unlinked = room.people.filter(
    ({ id, is, team }) =>
      !team && is !== "brain" && is !== "their-brain" && !taken.has(id),
  );
  const others =
    door?.people.filter(({ linkedTo, hasAsked }) => !linkedTo || hasAsked) ??
    [];
  const isOpen = door?.state === "open";
  return (
    <>
      <Part title={`From ${app}`} text={standing(door, app)} />
      {others.map((person) => (
        <div key={person.id} className={chatClass("", roomStyles.person)}>
          <Face person={person} />
          <span className={chatClass("", roomStyles.rowCopy)}>
            {person.name}
            <small
              className={chatClass(
                "",
                chatLayout.sessionNote,
                roomStyles.wholeNote,
              )}
            >
              {person.hasAsked
                ? "Asked to have their messages removed"
                : "Not linked"}
            </small>
          </span>
          {!person.linkedTo && unlinked.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              xstyle={roomStyles.personAction}
              aria-label={`Say who ${person.name} is`}
              onClick={() => setLinking(person)}
            >
              Link…
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            xstyle={roomStyles.personAction}
            aria-label={`Remove what ${person.name} wrote on ${app}`}
            onClick={() => setOpen(person)}
          >
            Remove…
          </Button>
        </div>
      ))}
      {!isOpen && first && shut && (
        <p className={chatClass("", roomStyles.asideText)}>{SHUT[shut]}</p>
      )}
      <div className={chatClass("", roomStyles.partActions)}>
        {!isOpen && first && !shut && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen("connect")}
          >
            Connect a channel
          </Button>
        )}
        {door && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen("disconnect")}
          >
            {door.state === "ended"
              ? `Delete what came from ${app}`
              : `Disconnect #${door.channel}`}
          </Button>
        )}
      </div>
      {open === "connect" && (
        <Connect
          room={room}
          app={app}
          channels={channels}
          change={change}
          onClose={close}
        />
      )}
      {open === "disconnect" && door && (
        <Disconnect door={door} app={app} change={change} onClose={close} />
      )}
      {linking && door && (
        <LinkPerson
          person={linking}
          people={unlinked}
          platform={door.platform}
          change={change}
          onClose={close}
        />
      )}
      {typeof open === "object" && door && (
        <RemovePerson
          room={room}
          person={open}
          platform={door.platform}
          change={change}
          onClose={close}
        />
      )}
    </>
  );
}

const appsOf = (channels: RoomDoorsView["channels"]): DoorPlatform[] => [
  ...new Set(channels.map(({ platform }) => platform)),
];

const connected = (channel: string): string =>
  `#${channel} is connected. What is said here is said there too.`;

function standing(door: Door | undefined, app: string): string {
  switch (door?.state) {
    case undefined:
      return `People in a ${app} channel can take part in this room without leaving ${app}.`;
    case "open":
      return connected(door.channel);
    case "stopped":
      return `Nothing goes between this room and #${door.channel} any more: only the team may read a connected channel and its room.`;
    case "ended":
      return `#${door.channel} is no longer connected. What was said there is still in this room.`;
  }
}

const SHUT: Record<NonNullable<RoomDoorsView["shut"]>, string> = {
  "no-brain": "The brain has to be in the room to connect a channel to it.",
  outsiders:
    "Someone here is not on this team, so no channel can be connected.",
};

type Change = (change: RoomDoorChange) => Promise<RoomDoorChanged>;

/** What the bot lacks where an app does not let it take part. */
const notAllowed = (platform: DoorPlatform, missing: string[]): string => {
  const what = missing.map((one) => `“${one}”`).join(" and ");
  return platform === "slack"
    ? `The brain's Slack app is still missing ${what}. Add it to the bot scopes, install the app again, then try again.`
    : `The brain's bot is still missing ${what} in this channel. In Discord, open Edit Channel → Permissions, allow it for the bot, save, then try again.`;
};
/** What an app's rules say of what its bots took over. */
const RULES: Record<DoorPlatform, string> = {
  discord:
    "Discord’s rules for bots ask you to delete what the bot collected once you stop using it. ",
  slack: "",
};

/** Why a change was not made, or not all of it. */
function problemOf(
  { outcome, missing = [] }: RoomDoorChanged,
  platform: DoorPlatform,
): string | undefined {
  switch (outcome) {
    case "done":
      return undefined;
    case "not-allowed":
      return notAllowed(platform, missing);
    case "closed":
      return "This channel cannot be connected to this room.";
    case "partly":
      return "Some messages could not be removed yet. Try again to remove the rest.";
  }
}

/** One question, and what to do about it. */
function Ask(props: {
  title: string;
  description: string;
  children?: ReactNode;
  /** What the button that does it says. */
  action: string;
  /** What has to be done first, while it has not been. */
  first?: string | undefined;
  what: RoomDoorChange | undefined;
  change: Change;
  platform: DoorPlatform;
  onClose: () => void;
}): ReactElement {
  const { what, platform } = props;
  const changing = useAction();
  const submit = async (): Promise<void> => {
    if (!what) return;
    await changing.run(
      async () => {
        const failed = problemOf(await props.change(what), platform);
        if (failed) return { failed };
        props.onClose();
        return undefined;
      },
      // The brain's log has the reason; here they can try it again.
      { failed: "Could not make this change. Try again." },
    );
  };
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        {props.children}
        {changing.failure && (
          <StudioStatus tone="error">{changing.failure}</StudioStatus>
        )}
        {what && props.first && (
          <p className={chatClass("", roomStyles.asideText)}>{props.first}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!what || props.first !== undefined || changing.running}
            onClick={() => void submit()}
          >
            {changing.running ? "One moment…" : props.action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Points({ children }: { children: ReactNode }): ReactElement {
  return <ul className={chatClass("", roomStyles.points)}>{children}</ul>;
}

function Connect(props: {
  room: Room;
  app: string;
  channels: RoomDoorsView["channels"];
  change: Change;
  onClose: () => void;
}): ReactElement {
  const { room, channels } = props;
  const free = channels.filter(({ isTeams, isTaken }) => isTeams && !isTaken);
  const [chosenId, setChosenId] = useState(free[0]?.channelId);
  const [isSure, setSure] = useState(false);
  const chosen = free.find(({ channelId }) => channelId === chosenId);
  const name = chosen ? `#${chosen.name}` : "the channel";
  const hasMany = appsOf(channels).length > 1;
  const app = chosen ? DOOR_PLATFORM_NAMES[chosen.platform] : props.app;
  const readers = {
    team: "people on our team",
    group: `people in the group ${room.name}`,
    room: "people in this room",
    person: "",
    brain: "",
  }[room.kind];
  return (
    <Ask
      title={`Connect a ${props.app} channel`}
      description={`To the room ${room.name}`}
      action={chosen ? `Connect ${name}` : "Connect"}
      first={
        isSure
          ? undefined
          : `Tick the box first, if only your team can read ${name}.`
      }
      what={
        chosen && {
          kind: "connect",
          platform: chosen.platform,
          channelId: chosen.channelId,
        }
      }
      change={props.change}
      platform={chosen?.platform ?? "discord"}
      onClose={props.onClose}
    >
      <div
        role="radiogroup"
        aria-label="Channels"
        className={chatClass("", roomStyles.choices)}
      >
        {channels.map((channel) => (
          <Choice
            key={`${channel.platform}:${channel.channelId}`}
            face={<SquareFace name="#" />}
            title={
              hasMany
                ? `${channel.name} on ${DOOR_PLATFORM_NAMES[channel.platform]}`
                : channel.name
            }
            note={
              !channel.isTeams
                ? "Guests can read this one, so it cannot be connected here"
                : channel.isTaken
                  ? "Already connected to another room"
                  : "Marked as your team’s channel"
            }
            checked={channel.channelId === chosenId}
            isRadio
            disabled={!channel.isTeams || channel.isTaken}
            onChoose={() => {
              setChosenId(channel.channelId);
              setSure(false);
            }}
          />
        ))}
      </div>
      {chosen ? (
        <>
          <Points>
            <li>
              New messages go both ways from now on. Earlier ones stay where
              they are.
            </li>
            <li>
              Everyone who reads {name} on {app} reads this room from now on,
              and the brain’s answers in it.
            </li>
            <li>{app} keeps its own copy of what is said here.</li>
          </Points>
          <label className={chatClass("", roomStyles.tick)}>
            <input
              type="checkbox"
              checked={isSure}
              onChange={({ target }) => setSure(target.checked)}
            />
            Only {readers} can read {name}
          </label>
        </>
      ) : (
        <p className={chatClass("", roomStyles.asideText)}>
          Mark a channel as your team’s under Connections first.
        </p>
      )}
    </Ask>
  );
}

function LinkPerson(props: {
  person: Writer;
  people: RoomPerson[];
  platform: DoorPlatform;
  change: Change;
  onClose: () => void;
}): ReactElement {
  const { person, people, platform } = props;
  const app = DOOR_PLATFORM_NAMES[platform];
  const [chosenId, setChosenId] = useState<string>();
  const chosen = people.find(({ id }) => id === chosenId);
  const isYou = chosen?.is === "you";
  return (
    <Ask
      title={`Who is ${person.name} on ${app}?`}
      description={`${app} ID ${person.id}`}
      action={chosen ? `Link to ${isYou ? "you" : chosen.name}` : "Link"}
      what={
        chosen && {
          kind: "link-person",
          person: person.id,
          account: chosen.id,
        }
      }
      change={props.change}
      platform={platform}
      onClose={props.onClose}
    >
      <div
        role="radiogroup"
        aria-label="People"
        className={chatClass("", roomStyles.choices)}
      >
        {people.map((one) => (
          <Choice
            key={one.id}
            face={<Face person={one} />}
            title={one.is === "you" ? `${one.name} (you)` : one.name}
            checked={one.id === chosenId}
            isRadio
            onChoose={() => setChosenId(one.id)}
          />
        ))}
      </div>
      <Points>
        <li>
          What {person.name} writes on {app} from now on is said here as{" "}
          {chosen ? (isYou ? "you" : chosen.name) : "the person you choose"}.
        </li>
        <li>
          The brain also gives that {app} account the same rights as the person
          has here, so be sure it is theirs.
        </li>
        <li>An admin can undo this under Settings, People.</li>
      </Points>
    </Ask>
  );
}

function RemovePerson(props: {
  room: Room;
  person: Writer;
  platform: DoorPlatform;
  change: Change;
  onClose: () => void;
}): ReactElement {
  const { room, person, platform } = props;
  const app = DOOR_PLATFORM_NAMES[platform];
  const api = useStudioApi();
  const { data: notes } = useQuery({
    queryKey: ["studio", "room-door-notes", room.id, person.name],
    queryFn: () => api.rooms.roomNotesOf(room.id, person.name),
  });
  return (
    <Ask
      title={`Remove what ${person.name} wrote on ${app}?`}
      description={
        person.messages === 1
          ? "One message in this room."
          : `${person.messages} messages in this room.`
      }
      action="Remove"
      what={{ kind: "remove-person", person: person.id }}
      change={props.change}
      platform={platform}
      onClose={props.onClose}
    >
      <Points>
        <li>It disappears from this room for everyone, also in Element.</li>
        <li>The brain deletes its own copy.</li>
        <li>
          Decisions, insights and action items made from it stay. Delete them on
          the Memory page or in the Library.
        </li>
        <li>
          {notes?.length === 0
            ? "No note you can read was made from it."
            : "Notes someone made from it stay, for you to decide about."}
          {notes && notes.length > 0 && (
            <ul>
              {notes.map(({ id, title, href }) => (
                <li key={id}>
                  <a href={href} target="_blank" rel="noreferrer">
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </li>
        <li>
          It stays on {app}, where {person.name} can delete it.
        </li>
      </Points>
    </Ask>
  );
}

function Disconnect(props: {
  door: Door;
  app: string;
  change: Change;
  onClose: () => void;
}): ReactElement {
  const { door, app } = props;
  const hasEnded = door.state === "ended";
  const [keep, setKeep] = useState(!hasEnded);
  return (
    <Ask
      title={
        hasEnded
          ? `Delete what came from ${app}?`
          : `Disconnect #${door.channel}?`
      }
      description={
        hasEnded
          ? "What was written here stays. Answers may then miss their question."
          : `From then on, nothing goes between this room and ${app}.`
      }
      action={hasEnded ? "Delete" : "Disconnect"}
      what={{ kind: "disconnect", keep }}
      change={props.change}
      platform={door.platform}
      onClose={props.onClose}
    >
      {!hasEnded && (
        <div
          role="radiogroup"
          aria-label="What was said"
          className={chatClass("", roomStyles.choices)}
        >
          <Choice
            title="Keep what was said"
            note="The conversation stays complete in this room."
            checked={keep}
            isRadio
            onChoose={() => setKeep(true)}
          />
          <Choice
            title={`Delete what came from ${app}`}
            note="What was written here stays. Answers may then miss their question."
            checked={!keep}
            isRadio
            onChoose={() => setKeep(false)}
          />
        </div>
      )}
      <p className={chatClass("", roomStyles.asideText)}>
        {RULES[door.platform]}
        What you do with your team’s messages is your decision.
      </p>
    </Ask>
  );
}
