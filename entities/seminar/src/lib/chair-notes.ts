import { recordFields, type EntityContentForm } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { ChairNote } from "./chair";

/** The entity type the chair reads as its notes. */
export const NOTE_ENTITY_TYPE = "note";

/** How many notes the chair reads for one question. */
export const CHAIR_NOTE_LIMIT = 3;

const titled = z.object({ title: z.string().min(1) });

/** A stored note, as the seminar reads it. */
export interface StoredNote {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
}

/**
 * A note's title and its text, in the form its reads hand it back: a body
 * is text whatever it opens with, a document is the text below its header.
 */
export function noteTitleAndText(
  note: StoredNote,
  form: EntityContentForm,
): { title: string; text: string } {
  const title = titled.safeParse(note.metadata);
  return {
    title: title.success ? title.data.title : note.id,
    text: recordFields(note, form).body,
  };
}

/** A stored note as the chair reads it: its title and its text. */
export function chairNoteOf(
  note: StoredNote,
  form: EntityContentForm,
): ChairNote {
  return noteTitleAndText(note, form);
}
