import {
  ENTRY_CHANGED_BY_ACTIONS,
  studioEntryAttachment,
  type RoomEntry,
  type StudioEntryContext,
} from "@brains/contracts";
import type { ChatAttachment } from "@brains/sdk/internal/interface-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import { contentLevel, type Asker, type Place } from "./place-level";

export type ReadEntry = (
  about: RoomEntry,
  level: UserPermissionLevel,
) => Promise<StudioEntryContext>;

const UNREADABLE = [
  "This room is about an entry of the brain that you may not read here, because of who can read along.",
  "When someone asks about the entry, say that you cannot read it in this room, and do not guess what it says.",
].join("\n");

/**
 * The entry a room is about, as everyone who reads along may see it. Read
 * anew for each turn, as people keep writing in it.
 */
export async function roomEntryAttachment(
  place: Place,
  asker: Asker,
  read: ReadEntry,
): Promise<ChatAttachment | undefined> {
  if (!place.about) return undefined;
  const entry = await read(place.about, contentLevel(place, asker));
  return entry
    ? studioEntryAttachment(entry, {
        intro: `The people in this room talk about this ${entry.typeLabel}: "${entry.title}". A message may begin with a passage quoted from it.`,
        howTo: [
          entry.fields.length === 0
            ? ENTRY_CHANGED_BY_ACTIONS
            : "You cannot change it from here: when they ask for other text, write it in your answer.",
        ],
      })
    : {
        kind: "text",
        filename: "room-entry.md",
        mediaType: "text/markdown",
        content: UNREADABLE,
        sizeBytes: new TextEncoder().encode(UNREADABLE).byteLength,
      };
}
