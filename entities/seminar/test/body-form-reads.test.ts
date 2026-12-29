import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import {
  notePage,
  readNotes,
} from "../src/datasources/seminar-notes-datasource";
import { chairNoteOf, type StoredNote } from "../src/lib/chair-notes";

/**
 * A note read in the body form: its content is text, whatever it opens
 * with, and its title is its metadata's.
 */
describe.each(BODY_OPENING_BLOCK_CASES)(
  "a note body that opens with %s",
  (_name, body) => {
    const note = {
      id: "religion",
      content: body,
      metadata: { title: "Religion" },
    };

    it("is the text the chair reads", () => {
      expect(chairNoteOf(note, "body")).toEqual({
        title: "Religion",
        text: body,
      });
    });

    it("is the text the note's page shows", () => {
      expect(notePage(note, "body")).toEqual({
        id: "religion",
        title: "Religion",
        body,
      });
    });

    it("is the text the notes' data source serves, in the form its reads state", async () => {
      const reads = {
        listEntities: async (): Promise<StoredNote[]> => [note],
        getEntity: async (): Promise<StoredNote> => note,
        getEntityReadForm: (): "body" => "body",
      };
      expect(await readNotes(reads, { query: { id: "religion" } })).toEqual({
        note: { id: "religion", title: "Religion", body },
      });
      expect(await readNotes(reads, {})).toMatchObject({
        notes: [{ id: "religion", title: "Religion" }],
      });
    });
  },
);
