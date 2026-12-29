import { z } from "@brains/utils/zod";

/** How long an unsaved draft is kept in this browser. */
export const DRAFT_RETENTION_MS: number = 7 * 24 * 60 * 60 * 1000;

const PREFIX = "studio.draft.";

/** An unsaved draft as this browser keeps it. */
const storedDraftSchema: z.ZodObject<{
  draft: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  body: z.ZodString;
  /** Its language versions by language, as edited. */
  versions: z.ZodOptional<
    z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodUnknown>>
  >;
  inboxId: z.ZodOptional<z.ZodString>;
  baseContentHash: z.ZodOptional<z.ZodString>;
  baseVersionHashes: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  needsReview: z.ZodOptional<z.ZodBoolean>;
  unconfirmed: z.ZodOptional<z.ZodBoolean>;
  writtenFrom: z.ZodOptional<z.ZodArray<z.ZodString>>;
  savedAt: z.ZodNumber;
}> = z.object({
  draft: z.record(z.string(), z.unknown()),
  body: z.string(),
  versions: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  inboxId: z
    .string()
    .regex(/^inbox-[a-f0-9-]{36}$/)
    .optional(),
  baseContentHash: z.string().optional(),
  baseVersionHashes: z.record(z.string(), z.string()).optional(),
  needsReview: z.boolean().optional(),
  unconfirmed: z.boolean().optional(),
  /** The brains whose answers were put into it. */
  writtenFrom: z.array(z.string()).optional(),
  savedAt: z.number(),
});

export type StoredDraft = z.output<typeof storedDraftSchema>;

/**
 * Where one person's unsaved draft of one entry is kept. Storage is already
 * per brain (each brain is its own origin); the person keeps two people who
 * share a browser apart.
 */
export function draftKey(principalId: string, documentKey: string): string {
  return `${PREFIX}${principalId}.${documentKey}`;
}

/** Keep a draft, leaving out every field that holds a credential. */
export function keepDraft(
  storage: Storage,
  key: string,
  input: StoredDraft & { secretFields: readonly string[] },
): string {
  const { secretFields, ...draft } = input;
  const record: StoredDraft = {
    ...draft,
    draft: Object.fromEntries(
      Object.entries(draft.draft).filter(
        ([name]) => !secretFields.includes(name),
      ),
    ),
  };
  const value = JSON.stringify(storedDraftSchema.parse(record));
  storage.setItem(key, value);
  return value;
}

/** The draft kept for this entry, unless it is older than a week or unreadable. */
export function recoverDraft(
  storage: Storage,
  key: string,
  now: number,
): StoredDraft | null {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  const parsed = storedDraftSchema.safeParse(parseJson(raw));
  if (!parsed.success || now - parsed.data.savedAt > DRAFT_RETENTION_MS) {
    storage.removeItem(key);
    return null;
  }
  return parsed.data;
}

export function forgetDraft(storage: Storage, key: string): void {
  storage.removeItem(key);
}

/** Immutable slots: removing a specific offer or superseded checkpoint cannot
 * race another tab writing a new value to the same key. Existing seven-day
 * copies use the document key itself. Never split an entry id on punctuation. */
function documentOf(key: string, prefix: string): string {
  return key.slice(prefix.length).replace(/^@[a-f0-9-]{36}\./, "");
}

export function draftCopies(
  storage: Storage,
  owner: string,
  document: string,
  now: number,
): { key: string; saved: StoredDraft }[] {
  const prefix = draftKey(owner, "");
  return Array.from({ length: storage.length }, (_, i) => storage.key(i))
    .flatMap((key) => {
      if (!key?.startsWith(prefix) || documentOf(key, prefix) !== document)
        return [];
      const saved = recoverDraft(storage, key, now);
      return saved ? [{ key, saved }] : [];
    })
    .sort((a, b) => b.saved.savedAt - a.saved.savedAt);
}

export interface DraftLocation {
  entityType: string;
  id: string | null;
  savedAt: number;
}

/** Return locations only. Home must not display text (even titles) from
 * local storage, or look up entries belonging to a different account. */
export function unfinishedWork(
  storage: Storage,
  principalId: string,
  now: number,
): DraftLocation[] {
  const prefix = draftKey(principalId, "");
  const locations = new Map<string, DraftLocation>();
  // Snapshot keys before recoverDraft prunes expired or malformed records.
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys) {
    if (!key?.startsWith(prefix)) continue;
    const document = documentOf(key, prefix);
    const match = /^([\w-]+):(.+)$/.exec(document);
    const entityType = match?.[1];
    const id = match?.[2];
    if (!entityType || !id || id === "." || id === "..") continue;
    const saved = recoverDraft(storage, key, now);
    if (
      saved &&
      saved.savedAt <= now &&
      saved.savedAt > (locations.get(document)?.savedAt ?? -1)
    )
      locations.set(document, {
        entityType,
        id: id === "create" ? null : id,
        savedAt: saved.savedAt,
      });
  }
  return [...locations.values()].sort((a, b) => b.savedAt - a.savedAt);
}

/** Forget every draft one person kept in this browser, as at logout. */
export function clearDrafts(storage: Storage, principalId: string): void {
  const own = `${PREFIX}${principalId}.`;
  Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => key?.startsWith(own) === true)
    .forEach((key) => storage.removeItem(key));
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    // An unreadable record is treated as no draft and removed by the caller.
    return undefined;
  }
}
