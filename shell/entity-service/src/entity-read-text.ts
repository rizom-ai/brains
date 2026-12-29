import { eq, inArray, and } from "drizzle-orm";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { EntityDB } from "./db";
import { entityReadText } from "./schema/entity-read-text";
import type { EntityReadText, FileText } from "./types";

/** Anything that reads and writes rows: the database or an open transaction. */
type ReadTextStore = Pick<EntityDB, "select" | "insert">;

type ReadTextRow = typeof entityReadText.$inferSelect;

export type FileReadingState = "unread" | EntityReadText["status"];

export type FileReadingStep = "read" | "findNoText" | "fail";

/**
 * What is known of a file's text. A file with no record is unread; the record
 * of any other holds its state. A reading is never lost to a later failure.
 */
export const fileReadingMachine: StateMachine<
  FileReadingState,
  FileReadingStep
> = defineStateMachine({
  name: "file reading",
  initial: ["unread"],
  states: ["unread", "failed", "read", "no-text"],
  steps: {
    read: { from: ["unread", "failed", "read", "no-text"], to: "read" },
    findNoText: {
      from: ["unread", "failed", "read", "no-text"],
      to: "no-text",
    },
    fail: { from: ["unread", "failed"], to: "failed" },
  },
});

/** Whether there is nothing left to read in the file. */
export function isFileReadingSettled(state: FileReadingState): boolean {
  return !fileReadingMachine.can(state, "fail");
}

function recordOf(row: ReadTextRow): EntityReadText | undefined {
  if (row.status === "failed")
    return { status: "failed", error: row.error ?? "" };
  if (row.unit === null || row.partsTotal === null) return undefined;
  if (row.status === "no-text")
    return { status: "no-text", unit: row.unit, total: row.partsTotal };
  if (row.status === "read" && row.text !== null && row.partsRead !== null)
    return {
      status: "read",
      text: row.text,
      unit: row.unit,
      read: row.partsRead,
      total: row.partsTotal,
    };
  return undefined;
}

/** What is known of the text of the file with this content hash. */
export async function readTextOf(
  database: ReadTextStore,
  contentHash: string,
): Promise<EntityReadText | undefined> {
  const [row] = await database
    .select()
    .from(entityReadText)
    .where(eq(entityReadText.contentHash, contentHash));
  return row && recordOf(row);
}

/** The text read from each of these files, by content hash; files with none are left out. */
export async function readTextsOf(
  database: Pick<EntityDB, "select">,
  contentHashes: readonly string[],
): Promise<Map<string, string>> {
  if (contentHashes.length === 0) return new Map();
  const rows = await database
    .select({
      contentHash: entityReadText.contentHash,
      text: entityReadText.text,
    })
    .from(entityReadText)
    .where(
      and(
        inArray(entityReadText.contentHash, [...new Set(contentHashes)]),
        eq(entityReadText.status, "read"),
      ),
    );
  return new Map(
    rows.flatMap(({ contentHash, text }) =>
      text === null ? [] : [[contentHash, text] as const],
    ),
  );
}

/** The content hashes whose files are read or have no text: nothing left to read. */
export async function settledReadHashes(
  database: Pick<EntityDB, "select">,
): Promise<Set<string>> {
  const rows = await database
    .select({ contentHash: entityReadText.contentHash })
    .from(entityReadText)
    .where(
      inArray(
        entityReadText.status,
        fileReadingMachine.states.filter(isFileReadingSettled),
      ),
    );
  return new Set(rows.map(({ contentHash }) => contentHash));
}

/** The content hashes whose files were read and have text. */
export async function readHashes(
  database: Pick<EntityDB, "select">,
): Promise<Set<string>> {
  const rows = await database
    .select({ contentHash: entityReadText.contentHash })
    .from(entityReadText)
    .where(eq(entityReadText.status, "read"));
  return new Set(rows.map(({ contentHash }) => contentHash));
}

/** The text indexed for a file: what was read, or nothing. */
export function indexedText(
  record: EntityReadText | undefined,
): string | undefined {
  return record?.status === "read" ? record.text : undefined;
}

/** Record what was read from a file, replacing any earlier record of it. */
export async function recordFileText(
  database: ReadTextStore,
  contentHash: string,
  fileText: FileText,
  readAt: number,
): Promise<void> {
  const step = fileText.status === "read" ? "read" : "findNoText";
  const values = {
    status: fileReadingMachine.steps[step].to,
    text: fileText.status === "read" ? fileText.text : null,
    unit: fileText.unit,
    partsRead: fileText.status === "read" ? fileText.read : null,
    partsTotal: fileText.total,
    error: null,
    readAt,
  };
  await database
    .insert(entityReadText)
    .values({ contentHash, ...values })
    .onConflictDoUpdate({ target: entityReadText.contentHash, set: values });
}

/**
 * Record a failed read. A file already read keeps its text: only a file
 * with no reading, or an earlier failure, records the failure.
 */
export async function recordReadFailure(
  database: ReadTextStore,
  contentHash: string,
  error: string,
  readAt: number,
): Promise<void> {
  const { from, to } = fileReadingMachine.steps.fail;
  const values = {
    status: to,
    text: null,
    unit: null,
    partsRead: null,
    partsTotal: null,
    error,
    readAt,
  };
  await database
    .insert(entityReadText)
    .values({ contentHash, ...values })
    .onConflictDoUpdate({
      target: entityReadText.contentHash,
      set: values,
      setWhere: inArray(entityReadText.status, from),
    });
}
