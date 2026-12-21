import type { EntityContentForm } from "@brains/contracts";
import type { ServiceDataSourceDeclaration } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { firstSentence } from "../templates/seminar-design";
import { noteTitleAndText, type StoredNote } from "../lib/chair-notes";

/*
 * The brain's own notes as its site reads them. The note type has no pages
 * of its own: a brain that holds seminars shows its notes beside them, so
 * the pages and what they read come with the seminars.
 */

const NOTE_ENTITY_TYPE = "note";

type NotePageSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  body: z.ZodString;
}>;

const notePageSchema: NotePageSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
});

/** A note as its page reads it. */
export type NotePage = z.output<typeof notePageSchema>;

export const noteDetailPageSchema: z.ZodObject<{ note: NotePageSchema }> =
  z.object({ note: notePageSchema });

export type NoteDetailPage = z.output<typeof noteDetailPageSchema>;

type NoteEntrySchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  opening: z.ZodString;
}>;

const noteEntrySchema: NoteEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  opening: z.string(),
});

export const noteListPageSchema: z.ZodObject<{
  notes: z.ZodArray<NoteEntrySchema>;
}> = z.object({ notes: z.array(noteEntrySchema) });

export type NoteListPage = z.output<typeof noteListPageSchema>;

/** A note's page: its title and its text, in the form its reads hand it back. */
export function notePage(note: StoredNote, form: EntityContentForm): NotePage {
  const { title, text } = noteTitleAndText(note, form);
  return { id: note.id, title, body: text };
}

/** A note's first paragraph of text: no heading, quote or list. */
function firstParagraph(body: string): string {
  return (
    body
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .find((block) => block !== "" && !/^(#|>|[-*] |\d+\. )/.test(block)) ?? ""
  );
}

/** A paragraph as plain words: its emphasis and links unmarked. */
function plain(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The notes' index: every note by title, each with its opening sentence. */
export function noteListPage(
  notes: readonly StoredNote[],
  form: EntityContentForm,
): NoteListPage {
  return {
    notes: notes
      .map((note) => notePage(note, form))
      .map(({ id, title, body }) => ({
        id,
        title,
        opening: firstSentence(plain(firstParagraph(body))),
      }))
      .sort((left, right) => left.title.localeCompare(right.title)),
  };
}

const notesQuerySchema = z.object({
  query: z.object({ id: z.string().min(1).optional() }).optional(),
});

/** The brain's notes, as their pages read them from it. */
export interface NoteReads {
  listEntities(request: { entityType: string }): Promise<StoredNote[]>;
  getEntity(request: {
    entityType: string;
    id: string;
  }): Promise<StoredNote | null>;
  /** What an ordinary read of the type hands back in content. */
  getEntityReadForm(entityType: string): EntityContentForm;
}

/** What a page asks of the notes: all of them, or the one its query names. */
export async function readNotes(
  reads: NoteReads,
  query: unknown,
): Promise<NoteListPage | NoteDetailPage> {
  const id = notesQuerySchema.parse(query).query?.id;
  // Asked once a note is read, so a brain with no note type reads none.
  const form = (): EntityContentForm =>
    reads.getEntityReadForm(NOTE_ENTITY_TYPE);
  if (id === undefined) {
    const notes = await reads.listEntities({ entityType: NOTE_ENTITY_TYPE });
    return notes.length > 0 ? noteListPage(notes, form()) : { notes: [] };
  }
  const note = await reads.getEntity({ entityType: NOTE_ENTITY_TYPE, id });
  if (!note) throw new Error(`No note ${id}`);
  return { note: notePage(note, form()) };
}

/** The notes' source as the brain registers it: `seminar:notes`. */
export function seminarNotesDataSource(): ServiceDataSourceDeclaration {
  return {
    id: "notes",
    name: "Seminar Notes DataSource",
    description: "The brain's own notes: all of them, or one by its id",
    fetch: (query, { corpus }): Promise<NoteListPage | NoteDetailPage> =>
      readNotes(corpus, query),
  };
}
