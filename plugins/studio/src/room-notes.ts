import { studioRoomPath } from "./chat-workspace";
import type { StudioRequestAccess } from "./editor-contracts";
import type { RoomNoteLink } from "./room-notes-contract";
import type { StudioContext } from "./studio-context";
import { studioEntityPath } from "./studio-paths";

const LIMIT = 200;

/**
 * The notes made from what someone said in a room, of those this person may
 * read. A note links to the room it was made in, and names who said what.
 */
export async function roomNotes(
  context: StudioContext,
  access: Pick<StudioRequestAccess, "visibilityScope">,
  input: { roomId: string; name: string; routePath: string },
): Promise<RoomNoteLink[]> {
  const notes = await context.entityService.listEntities({
    entityType: "note",
    options: {
      limit: LIMIT,
      filter: {
        visibilityScope: access.visibilityScope,
        contentContains: `(${studioRoomPath(input.roomId)}&`,
      },
    },
  });
  return notes
    .filter(({ content }) => content.includes(`> **${input.name}**, `))
    .map((note) => ({
      id: note.id,
      // Read as its body, which is what its type names it from.
      title: context.shapes.displayTitle(note) ?? note.id,
      href: studioEntityPath(input.routePath, "note", note.id),
    }));
}
