import type { RoomPerson } from "@brains/contracts";

/** The people whose name is being typed after an @ right before the cursor. */
export function mentionSuggestions(
  text: string,
  cursor: number,
  people: readonly RoomPerson[],
): RoomPerson[] {
  const typed = typedName(text, cursor);
  if (typed === undefined) return [];
  const start = typed.toLocaleLowerCase();
  return people.filter(
    ({ name, is }) =>
      is !== "you" &&
      name.toLocaleLowerCase() !== start.trimEnd() &&
      [name, ...name.split(" ")].some((part) =>
        part.toLocaleLowerCase().startsWith(start),
      ),
  );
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
): string[] {
  // The longest name first, so "@Ada Lovelace" is not also "@Ada".
  return [...people]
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
    ).ids;
}

/** What stands between the last @ and the cursor, if that can be a name. */
function typedName(text: string, cursor: number): string | undefined {
  return /(?:^|[\s(])@([^@\n]{0,60})$/u.exec(text.slice(0, cursor))?.[1];
}
