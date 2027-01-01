import type { LibraryContext } from "../../src/library-selection";
type Mode = LibraryContext["mode"];
type Intent = { mode: Mode } | { unsupported: Mode } | { clarify: true };
/** A read-only local shortcut, never an instruction to a provider or a room. */
export function selectionFollowup(
  text: string,
  modes: readonly string[],
): Intent | null {
  const match =
    /^(?:please )?(?:show|view|display) (?:those|them|these|this selection) (?:as|in|on) (?:a |the )?(board|calendar|map|timeline|list)(?: (?:or|and) (?:a |the )?(board|calendar|map|timeline|list))?[.?!]?$/i.exec(
      text.trim().toLowerCase(),
    );
  if (!match) return null;
  if (match[2]) return { clarify: true };
  const mode = match[1];
  if (
    mode !== "map" &&
    mode !== "timeline" &&
    mode !== "list" &&
    mode !== "calendar" &&
    mode !== "board"
  )
    return null;
  return modes.includes(mode) ? { mode } : { unsupported: mode };
}
