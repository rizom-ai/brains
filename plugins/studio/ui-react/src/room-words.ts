import type {
  Room,
  RoomDoorPlate,
  RoomMessageView,
  RoomPerson,
} from "@brains/contracts";

const isOther = ({ is }: RoomPerson): boolean => is !== "you" && is !== "brain";
export const firstName = (name: string): string => name.split(" ")[0] ?? name;

/** Who can read this, in one line; shorter on a phone. */
export function whoReads(room: Room, phone = false): string {
  const { kind, people, door, teams } = room;
  if (room.access === "over") return "Your team left this room";
  if (teams?.length) return teamsIn(room, phone);
  const others = people.filter(isOther);
  const brain = people.some(({ is }) => is === "brain");
  if (kind === "brain") return "Only you";
  if (kind === "person") {
    return others.length > 0
      ? "Only the two of you"
      : "Only you are still here";
  }
  const count = others.length + 1;
  const who =
    kind === "team"
      ? "Everyone on the team"
      : phone || count > 5
        ? `${count} ${count === 1 ? "person" : "people"}`
        : ["You", ...others.map(({ name }) => firstName(name))].join(", ");
  if (brain && door) return `${who}, the brain and ${channelName(door)}`;
  return brain ? `${who} and the brain` : `${who}, without the brain`;
}

/** How many each team has here; the brains come along. */
function teamsIn({ people, teams = [] }: Room, phone: boolean): string {
  const count = (team: string | undefined): number =>
    people.filter(
      (one) =>
        one.team === team && one.is !== "brain" && one.is !== "their-brain",
    ).length;
  const names = teams.map(({ name }) => name);
  if (phone) return `Your team and ${names.join(" and ")}`;
  const invited = teams.filter(({ id }) => count(id) === 0);
  const here = teams.filter((team) => !invited.includes(team));
  const parts = [
    `${count(undefined)} from your team`,
    ...here.map(({ id, name }) => `${count(id)} from ${name}`),
  ];
  const brains = ["the brain", "both brains"][here.length] ?? "their brains";
  const waiting =
    invited.length > 0
      ? ` · ${invited.map(({ name }) => name).join(" and ")} invited`
      : "";
  return `${parts.join(", ")} and ${brains}${waiting}`;
}

/** The other teams, as people speak of them. */
export const teamNames = ({ teams = [] }: Room): string =>
  teams.map(({ name }) => name).join(" and ");

/** The connected channel, as people speak of it. */
export const channelName = ({ app, channel }: RoomDoorPlate): string =>
  `#${channel} on ${app}`;

/** What a message says, in one line. */
export function bodyText(body: RoomMessageView["body"]): string {
  switch (body.kind) {
    case "text":
    case "note":
      return body.text;
    case "file":
      return body.name;
    case "removed":
      return "This message was removed.";
    case "unreadable":
      return "This message cannot be read here yet.";
  }
}

/** A message's words, apart from the passage it begins with. */
export function splitQuote(text: string): { quote?: string; rest: string } {
  const lines = text.split("\n");
  const end = lines.findIndex((line) => !/^>( |$)/.test(line));
  const quoted = lines.slice(0, end < 0 ? lines.length : end);
  if (quoted.length === 0) return { rest: text };
  return {
    quote: quoted.map((line) => line.replace(/^> ?/, "")).join("\n"),
    rest: lines.slice(quoted.length).join("\n").trim(),
  };
}

const PASSAGE_LENGTH = 4_000;

/** Words about a passage, which begins them as Matrix apps quote. */
export function withQuote(passage: string, text: string): string {
  const trimmed = passage.trim();
  const shown =
    trimmed.length > PASSAGE_LENGTH
      ? `${trimmed.slice(0, PASSAGE_LENGTH)}…`
      : trimmed;
  const quote = shown
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return `${quote}\n\n${text}`;
}

/** The others in a room, as few words as tell it apart. */
export function othersIn({ people }: Room): string {
  const names = people.filter(isOther).map(({ name }) => firstName(name));
  if (names.length === 0) return "Nobody else";
  return names.length > 3
    ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`
    : names.join(", ");
}

/** The line under a room's name in the list. */
export function roomPreview(room: Room): string {
  const { kind, people, last } = room;
  if (kind === "brain") return "Your ongoing chat, also in Element";
  if (room.access === "over") return "Your team left";
  if (room.access === "keys-elsewhere") return "Locked here for now";
  if (!last)
    return room.teams?.length ? `With ${teamNames(room)}` : "Nothing said yet";
  const said = splitQuote(bodyText(last.body));
  const text = said.rest === "" ? (said.quote ?? "") : said.rest;
  const from = people.find(({ id }) => id === last.from);
  if (last.body.kind === "note") {
    return `${from?.is === "you" ? "You" : firstName(from?.name ?? "Someone")} ${text}`;
  }
  if (from?.is === "you") return `You: ${text}`;
  const name = from ? firstName(from.name) : last.name;
  return kind === "person" || !name ? text : `${name}: ${text}`;
}

/** One of the six colors, the same one for a person everywhere. */
export function toneOf({ id }: Pick<RoomPerson, "id">): number {
  return [...id].reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % 6;
}
