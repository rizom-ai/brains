import type {
  Room,
  RoomPerson,
  RoomSendInput,
  RoomTeam,
} from "@brains/contracts";

const audiences = ["everyone", "here"] as const;

function available(room: Room, name: string): boolean {
  return (
    room.kind !== "person" &&
    room.kind !== "brain" &&
    !room.people.some(
      (person) => person.name.toLowerCase().split(/\s/u)[0] === name,
    )
  );
}

/** Never expand quoted lines, addresses, or a name that belongs to a person. */
export function roomAudience(
  room: Room,
  text: string,
): RoomSendInput["audience"] {
  let fenced = false;
  const lines = text.split("\n").filter((line) => {
    if (/^\s*(?:```|~~~)/u.test(line)) {
      fenced = !fenced;
      return false;
    }
    return !fenced && !line.trimStart().startsWith(">") && !line.includes("`");
  });
  return audiences.find((name) => {
    const token = new RegExp(
      `(?:^|[\\s(])@${name}(?=$|[\\s),!?;]|[.:](?:\\s|$))`,
      "iu",
    );
    return available(room, name) && lines.some((line) => token.test(line));
  });
}

export function roomSuggestions(
  room: Room,
  text: string,
  cursor: number,
): RoomPerson[] {
  const typed = typedName(text, cursor)?.toLowerCase();
  const names = mentionSuggestions(text, cursor, room.people, room.teams);
  if (typed === undefined) return names;
  return [
    ...names,
    ...audiences
      .filter(
        (name) =>
          name !== typed && name.startsWith(typed) && available(room, name),
      )
      .map((name) => ({ id: `audience:${name}`, name })),
  ];
}

/** The people whose name is being typed after an @ right before the cursor. */
export function mentionSuggestions(
  text: string,
  cursor: number,
  people: readonly RoomPerson[],
  teams: readonly RoomTeam[] = [],
): RoomPerson[] {
  const typed = typedName(text, cursor);
  if (typed === undefined) return [];
  const start = typed.toLocaleLowerCase();
  return people.filter((person) => {
    const { name, is } = person;
    return (
      is !== "you" &&
      name.toLocaleLowerCase() !== start.trimEnd() &&
      [name, ...name.split(" "), ...teamNamesOf(person, teams)].some((part) =>
        part.toLocaleLowerCase().startsWith(start),
      )
    );
  });
}

/**
 * What to write for someone: their name, or the team's for its brain when
 * somebody else here has the same name.
 */
export function mentionOf(
  person: RoomPerson,
  people: readonly RoomPerson[],
  teams: readonly RoomTeam[] = [],
): string {
  const { id, name } = person;
  const isShared = people.some((one) => one.id !== id && one.name === name);
  return (isShared ? teamNamesOf(person, teams)[0] : undefined) ?? name;
}

/** Another team's brain answers to the name of its team too. */
function teamNamesOf(
  { is, team }: RoomPerson,
  teams: readonly RoomTeam[],
): string[] {
  const found = teams.find(({ id }) => id === team);
  return is === "their-brain" && found ? [found.name, found.id] : [];
}

/** The text with the name being typed written out, and the cursor after it. */
export function completeMention(
  text: string,
  cursor: number,
  name: string,
): { text: string; cursor: number } {
  const start = cursor - (typedName(text, cursor)?.length ?? 0);
  const before = `${text.slice(0, start)}${name} `;
  return {
    text: before + text.slice(cursor).replace(/^ /, ""),
    cursor: before.length,
  };
}

/** The ids of the people whose @name is in the text. */
export function mentionedIn(
  text: string,
  people: readonly RoomPerson[],
  teams: readonly RoomTeam[] = [],
): string[] {
  const { ids } = namesOf(people, teams).reduce<{
    rest: string;
    ids: string[];
  }>(
    ({ rest, ids }, { id, name }) => {
      const parts = rest.split(
        new RegExp(
          `(?<![\\p{L}\\p{N}])@${RegExp.escape(name)}(?![\\p{L}\\p{N}])`,
          "giu",
        ),
      );
      return parts.length > 1
        ? { rest: parts.join("\n"), ids: [...ids, id] }
        : { rest, ids };
    },
    { rest: text, ids: [] },
  );
  return [...new Set(ids)];
}

interface Named {
  id: string;
  name: string;
}
/** The longest name first, so "@Ada Lovelace" is not also "@Ada". */
function namesOf(
  people: readonly RoomPerson[],
  teams: readonly RoomTeam[],
): Named[] {
  return [
    ...people.map(({ id, name }) => ({ id, name })),
    // Somebody's own name goes before the same name of a team.
    ...people.flatMap((person) =>
      teamNamesOf(person, teams).map((name) => ({ id: person.id, name })),
    ),
  ].sort((one, other) => other.name.length - one.name.length);
}

/** The text in pieces, every other one an @name of someone here, or of all. */
export function splitMentions(text: string, room: Room): string[] {
  const names = [
    ...namesOf(room.people, room.teams ?? []).map(({ name }) => name),
    ...(roomAudience(room, text) ? audiences : []),
  ].map((name) => RegExp.escape(name));
  return names.length === 0
    ? [text]
    : text.split(
        new RegExp(
          `(?<![\\p{L}\\p{N}])(@(?:${names.join("|")}))(?![\\p{L}\\p{N}])`,
          "giu",
        ),
      );
}

/** What stands between the last @ and the cursor, if that can be a name. */
function typedName(text: string, cursor: number): string | undefined {
  return /(?:^|[\s(])@([^@\n]{0,60})$/u.exec(text.slice(0, cursor))?.[1];
}
