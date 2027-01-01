import { useMemo, useState } from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import type { EditorMode } from "./editor-workflow";
import { noteHeader, opensWithTitle } from "./note-writing";

/** What a note is called when nothing in it names it. */
const NAMELESS = "Untitled";

const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && !value.trim());

export interface EntryTitle {
  /** The saved text opens with the title, so the title is edited there. */
  inBody: boolean;
  /** What the text calls an entry whose own title is empty. */
  derived?: string;
}

/** Where an open entry's title is: in its field, or at the top of its text. */
export function useEntryTitle(input: {
  mode: EditorMode;
  draft: Readonly<Record<string, unknown>>;
  /** The body is the whole document, which has no title field. */
  raw: boolean;
  /** The title the heading edits in place. */
  field: FieldDescriptor | undefined;
  canEdit: boolean;
  /** The entry's name, as the path above it says it. */
  title: string;
  issues: readonly ValidationIssue[] | undefined;
}): EntryTitle {
  const { mode, raw, field, title } = input;
  const entity = mode.kind === "edit" ? mode.entity : undefined;
  const untitled =
    field?.required === false &&
    isBlank(entity?.frontmatter[field.name]) &&
    isBlank(input.draft[field.name]);
  // Use the saved heading, not each keystroke, so editing the first line
  // doesn't move the entire page under the cursor.
  const saved = raw || untitled ? entity?.body : undefined;
  const opens = useMemo(
    () =>
      saved !== undefined &&
      opensWithTitle(
        raw ? saved.slice(noteHeader(saved).length) : saved,
        title,
      ),
    [saved, raw, title],
  );
  const needed =
    !raw &&
    input.canEdit &&
    (!opens ||
      input.issues?.some(({ path }) => path[0] === field?.name) === true);
  // A field that was there stays while the entry is open: a save in between
  // must not take it from under the cursor.
  const entry = entity && `${entity.entityType}:${entity.id}`;
  const [kept, setKept] = useState({ entry, shown: needed });
  if (kept.entry !== entry || (needed && !kept.shown))
    setKept({ entry, shown: needed });
  const named = entity?.displayTitle?.trim();
  return {
    inBody: opens && !needed && !(kept.entry === entry && kept.shown),
    ...(untitled && named && named !== NAMELESS && { derived: named }),
  };
}
