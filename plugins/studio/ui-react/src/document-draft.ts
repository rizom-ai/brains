import type { DocumentDetails } from "./api";

export type DocumentField = "title" | "description";
const FIELDS: readonly DocumentField[] = ["title", "description"];

/** A document's words as a person writes them, over the version last read. */
export interface DocumentDraft extends Record<DocumentField, string> {
  readonly read: DocumentDetails;
  /** What each field became elsewhere while something else was written in it. */
  readonly newer: Readonly<Partial<Record<DocumentField, string>>>;
}

const wordsOf = (details: DocumentDetails): Record<DocumentField, string> => ({
  title: details.title,
  description: details.description ?? "",
});

/** The draft over a version just read: fields nobody wrote in follow it. */
export function draftOver(
  held: DocumentDraft | null,
  read: DocumentDetails,
): DocumentDraft {
  const latest = wordsOf(read);
  if (held?.read.id !== read.id) return { ...latest, read, newer: {} };
  const before = wordsOf(held.read);
  const kept = FIELDS.filter(
    (field) => held[field] !== before[field] && held[field] !== latest[field],
  );
  return {
    ...latest,
    ...Object.fromEntries(kept.map((field) => [field, held[field]])),
    read,
    newer: Object.fromEntries(
      kept.flatMap((field) =>
        latest[field] !== before[field] || field in held.newer
          ? [[field, latest[field]]]
          : [],
      ),
    ),
  };
}

/** The draft with other words in it. Taking the newer ones settles them. */
export function draftWritten(
  draft: DocumentDraft,
  words: Partial<Record<DocumentField, string>>,
): DocumentDraft {
  const next = { ...draft, ...words };
  return {
    ...next,
    newer: Object.fromEntries(
      FIELDS.flatMap((field) => {
        const newer = draft.newer[field];
        return newer === undefined || newer === next[field]
          ? []
          : [[field, newer]];
      }),
    ),
  };
}

export function draftUnsaved(draft: DocumentDraft): boolean {
  const stored = wordsOf(draft.read);
  return FIELDS.some((field) => draft[field] !== stored[field]);
}
