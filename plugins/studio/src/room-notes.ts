import { studioRoomPath } from "./chat-workspace";
import type { StudioRequestAccess } from "./editor-contracts";
import { entityDisplayTitle } from "./entity-display-title";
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
  access: StudioRequestAccess,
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
      title: entityDisplayTitle(context, note) ?? note.id,
      href: studioEntityPath(input.routePath, "note", note.id),
    }));
}
