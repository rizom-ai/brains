import type { RoomPerson, RoomTeam } from "@brains/contracts";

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
  const named = people.flatMap((person) =>
    [person.name, ...teamNamesOf(person, teams)].map((name) => ({
      id: person.id,
      name,
    })),
  );
  // The longest name first, so "@Ada Lovelace" is not also "@Ada".
  const { ids } = named
    .sort((one, other) => other.name.length - one.name.length)
    .reduce<{ rest: string; ids: string[] }>(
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

/** What stands between the last @ and the cursor, if that can be a name. */
function typedName(text: string, cursor: number): string | undefined {
  return /(?:^|[\s(])@([^@\n]{0,60})$/u.exec(text.slice(0, cursor))?.[1];
}
