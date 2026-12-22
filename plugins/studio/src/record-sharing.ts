import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  bookPreview,
  documentFile,
  readerFileFormat,
  type BookPreview,
} from "./document-file";
import { entityTypeLabels } from "./config";
import { jsonResponse } from "./editor-response";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";

/** Serialize this write with every other interactive write to the record,
 * Studio's or a workspace's, through the shell's one queue. */
export function withSharingWrite(
  context: StudioContext,
  record: Pick<BaseEntity, "entityType" | "id">,
  write: () => Promise<Response>,
): Promise<Response> {
  return context.entitySharing().write(record, write);
}

const target = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  contentHash: z.string().min(1),
});
const confirmed = target.extend({
  confirmation: z.string().length(64),
  operationId: z.uuid(),
});
type SharingBridge = ReturnType<StudioContext["entitySharing"]>;
export type RecordSharingRequest = {
  entityType: string;
  id: string;
  contentHash: string;
} & Parameters<SharingBridge["manage"]>[2];
const requestSchema: z.ZodType<RecordSharingRequest> = z.discriminatedUnion(
  "action",
  [
    target.extend({ action: z.literal("prepare") }),
    confirmed.extend({
      action: z.literal("grant"),
      personId: z.string().min(1),
    }),
    confirmed.extend({
      action: z.literal("grant-group"),
      groupId: z.string().min(1),
    }),
    confirmed.extend({
      action: z.literal("revoke"),
      grantId: z.string().min(1),
    }),
  ],
);
export type RecordSharingPanel = NonNullable<
  Awaited<ReturnType<SharingBridge["manage"]>>
> & {
  title: string;
  visibility: BaseEntity["visibility"];
  /** The type as people call it, such as "Board card". */
  label: string;
  /** The record is shared as its own stored file. */
  file: boolean;
};
/** How any record a reader may open is listed, shared or published. */
export interface ReaderRecord {
  entityType: string;
  /** The type as people call it, such as "Refined note". */
  label: string;
  /** How the item opens: as text, or as its own stored PDF or EPUB. */
  format: "text" | "pdf" | "epub" | "image";
  title: string;
  updated: string;
}
export interface SharedRecord extends ReaderRecord {
  grantId: string;
}
/** What a reader opens: the declared facts, own text or book contents. */
export interface ReaderContent {
  facts?: readonly ReaderFact[];
  body?: string;
  book?: BookPreview;
}
export type SharedDetail = SharedRecord & ReaderContent;
export type ReaderView = NonNullable<ReturnType<SharingBridge["view"]>>;
export type ReaderFact = NonNullable<ReaderView["facts"]>[number];
export type ReceivedRecord = Awaited<
  ReturnType<SharingBridge["received"]>
>[number];

/** How an item opens. A stored file Studio cannot render is not offered. */
function formatOf(
  entity: BaseEntity,
  view: ReaderView,
): ReaderRecord["format"] | undefined {
  return view.file ? readerFileFormat(entity) : "text";
}

function typeLabel(context: StudioContext, entityType: string): string {
  return entityTypeLabels(entityType, context.entityDisplay?.[entityType])
    .label;
}

export const missing = (): Response =>
  jsonResponse({ error: "Record not found" }, 404);
const unavailable = (): Response =>
  jsonResponse({ error: "Sharing is unavailable. Try again." }, 503);

/** Admin and same-origin checks run in the route before parsing. A confirmed
 * operation cannot mint a new key or follow a record to a new instance. */
export async function manageRecordSharing(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return jsonResponse({ error: "Invalid sharing request" }, 400);
  const stale = (): Response =>
    jsonResponse(
      { error: "Sharing has changed. Reopen the item and review access." },
      409,
    );
  const manage = async (): Promise<Response> => {
    const { entityType, id, contentHash } = input.data;
    if (!context.entityService.getEntityTypes().includes(entityType))
      return missing();
    const record = await context.entityService.getEntityRaw({
      entityType,
      id,
      visibilityScope: access.visibilityScope,
      source: true,
    });
    if (!record) return missing();
    const view = context.entitySharing().view(record);
    if (!view || !formatOf(record, view)) return missing();
    if (record.contentHash !== contentHash) return stale();
    const panel = await context
      .entitySharing()
      .manage(access.principal, record, input.data);
    if (!panel) return stale();
    // Show exactly what was prepared, even if a file was retitled since
    // the Admin opened its details (the bytes still have the same hash).
    return jsonResponse({
      ...panel,
      title: sharedTitle(context, record, view),
      visibility: record.visibility,
      label: typeLabel(context, record.entityType),
      file: view.file === true,
    } satisfies RecordSharingPanel);
  };
  try {
    return input.data.action === "grant" || input.data.action === "grant-group"
      ? await withSharingWrite(context, input.data, manage)
      : await manage();
  } catch {
    // A grant may have committed before the panel refresh failed. Let the
    // caller retry the same operation rather than claim it was rolled back.
    return unavailable();
  }
}

const selector = z.strictObject({ grant: z.string().min(1) });
const detailQuery = selector.extend({
  section: z
    .string()
    .regex(/^[1-9]\d{0,8}$/)
    .transform(Number)
    .optional(),
});
const fileQuery = selector.extend({ download: z.literal("1").optional() });
export function params(request: Request): Record<string, string> | null {
  const query = new URL(request.url).searchParams;
  const fields = Object.fromEntries(query);
  return Object.keys(fields).length === query.size ? fields : null;
}

/** The same projection for search and private chat. No file references,
 * descriptions, linked content or metadata from the generating entry. */
export async function sharedText(
  context: StudioContext,
  { entity, view }: Pick<ReceivedRecord, "entity" | "view">,
): Promise<string> {
  const facts = (view.facts ?? []).map(
    ({ label, value }) => `${label}: ${value}`,
  );
  const text = view.file
    ? await context.entityService
        .fileTextOf(entity)
        .then((reading) => (reading?.status === "read" ? reading.text : ""))
    : (view.body ?? "");
  return [...facts, text].filter(Boolean).join("\n\n");
}

function sharedTitle(
  context: StudioContext,
  entity: BaseEntity,
  view: ReaderView,
): string {
  // A stored file is named by its upload, which is the reader's file too.
  const filename = entity.metadata["filename"];
  return (
    view.title ??
    (view.file && typeof filename === "string" && filename.trim()
      ? filename.trim()
      : `Untitled ${typeLabel(context, entity.entityType).toLowerCase()}`)
  );
}

/** A record as a reader lists it: never its id, path or metadata. */
export function readerSummary(
  context: StudioContext,
  entity: BaseEntity,
  view: ReaderView,
): ReaderRecord | undefined {
  const format = formatOf(entity, view);
  if (!format) return undefined;
  return {
    entityType: entity.entityType,
    label: typeLabel(context, entity.entityType),
    format,
    title: sharedTitle(context, entity, view),
    updated: entity.updated,
  };
}

export function sharedSummary(
  context: StudioContext,
  { entity, view, grantId }: ReceivedRecord,
): SharedRecord | undefined {
  const record = readerSummary(context, entity, view);
  return record && { grantId, ...record };
}

/** A shared record as a reader lists it, with what its projections read. */
export type SharedItem = { record: SharedRecord } & Pick<
  ReceivedRecord,
  "entity" | "view"
>;

/** The records this person can open now, by grant. received() also matches
 * the current sharing key, so a reissued grant is a different entry. */
export async function receivedItems(
  context: StudioContext,
  principal: StudioRequestAccess["principal"],
): Promise<Map<string, SharedItem>> {
  const received = await context.entitySharing().received(principal);
  return new Map(
    received.flatMap((match) => {
      const record = sharedSummary(context, match);
      const { grantId, entity, view } = match;
      return record ? [[grantId, { record, entity, view }] as const] : [];
    }),
  );
}

/** A slow read can outlive the login it started under. Before disclosing
 * anything, require the same login, person and role as at the start. */
export async function reauthorize(
  request: Request,
  access: StudioRequestAccess,
  requireAccess: (request: Request) => Promise<StudioRequestAccess | Response>,
  changed: () => Response,
): Promise<StudioRequestAccess | Response> {
  request.signal.throwIfAborted();
  const fresh = await requireAccess(request);
  if (fresh instanceof Response) return fresh;
  return fresh.principal.userId === access.principal.userId &&
    fresh.principal.personId === access.principal.personId &&
    fresh.permissionLevel === access.permissionLevel
    ? fresh
    : changed();
}

type Stamp = Pick<BaseEntity, "contentHash" | "updated">;

/** The same content and the same save as when it was first read. */
export function unchanged(
  before: Stamp | undefined,
  now: Stamp | undefined,
): boolean {
  return (
    !!before &&
    !!now &&
    now.contentHash === before.contentHash &&
    now.updated === before.updated
  );
}

/** Only the record's own text or book contents. Never serialize metadata,
 * resolved references, backlinks, the generating entry or sibling pages. */
export async function sharedRecords(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  canChat: boolean,
): Promise<Response> {
  const query = params(request);
  if (!query) return missing();
  const input = Object.keys(query).length
    ? detailQuery.safeParse(query)
    : undefined;
  if (input && !input.success) return missing();
  const { grant, section } = input?.data ?? {};
  const userId = access.principal.userId;
  try {
    const received = await context
      .entitySharing()
      .received(access.principal, grant);
    if (grant === undefined) {
      const records = received
        .flatMap((match) => sharedSummary(context, match) ?? [])
        .sort((a, b) => b.updated.localeCompare(a.updated));
      return jsonResponse({
        userId,
        records,
        ...(canChat && { canChat: true }),
      });
    }
    const match = received[0];
    if (!match) return missing();
    const record = sharedSummary(context, match);
    if (!record || (section !== undefined && record.format !== "epub"))
      return missing();
    const detail: SharedDetail = record;
    if (match.view.facts) detail.facts = match.view.facts;
    if (record.format === "text") {
      if (match.view.body !== undefined) detail.body = match.view.body;
    } else if (record.format === "epub") {
      const book = await bookPreview(context, match.entity, section);
      if (book) detail.book = book;
      else if (section !== undefined) return missing();
    }
    return jsonResponse({ userId, record: detail });
  } catch {
    // Grant and preview failures can include private paths or source text.
    return unavailable();
  }
}

/** A fresh session and parent grant for every preview, range and download.
 * There is no endpoint taking a digest or an ordinary document id here. */
export async function sharedFile(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const query = fileQuery.safeParse(params(request));
  if (!query.success) return missing();
  try {
    const [match] = await context
      .entitySharing()
      .received(access.principal, query.data.grant);
    if (!match?.view.file) return missing();
    const format = readerFileFormat(match.entity);
    if (!format) return missing();
    const download = format === "epub" || query.data.download === "1";
    return (
      (await documentFile(context, match.entity, download, {
        sharedRange: request.headers.get("Range"),
      })) ?? missing()
    );
  } catch {
    // Do not expose storage details or fall back to an unchecked file read.
    return unavailable();
  }
}

/** Never include names or counts on an editor's ordinary read. */
export async function sharingDisclosure(
  context: StudioContext,
  access: StudioRequestAccess,
  record: BaseEntity,
): Promise<{ canShare?: true; audience?: string; audienceUnknown?: true }> {
  // Offer Share only where managing it can succeed: a readable format too.
  const view = context.entitySharing().view(record);
  if (!view || !formatOf(record, view)) return {};
  const admin = access.permissionLevel === "admin";
  try {
    const audience = await context
      .entitySharing()
      .audience(access.principal, record);
    return {
      ...(admin && { canShare: true }),
      ...(audience &&
        "acknowledgement" in audience && {
          audience: audience.acknowledgement,
        }),
    };
  } catch {
    // The editor may read the record, but a failed lookup cannot rule out readers.
    return { audienceUnknown: true };
  }
}

export async function checkAudience(
  context: StudioContext,
  access: StudioRequestAccess,
  record: BaseEntity,
  next: BaseEntity["visibility"],
  acknowledged?: string,
): Promise<Response | null> {
  const view = context.entitySharing().view(record);
  if (!view) return null;
  try {
    const audience = await context
      .entitySharing()
      .audience(access.principal, record, next);
    if (!audience) return null;
    if ("adminRequired" in audience)
      return jsonResponse(
        {
          error:
            "Only an Admin can narrow who sees this record, because it is shared with individual readers.",
        },
        403,
      );
    if (audience.acknowledgement === acknowledged) return null;
    return jsonResponse(
      {
        error: audience.ending
          ? `Changing visibility ends individual access for ${audience.ending.join(", ")}. Save and end sharing?`
          : view.file
            ? "Additional readers can now see the title and download the file. Save anyway?"
            : "Additional readers will now see your edits. Save anyway?",
        code: "sharing-audience",
        acknowledgement: audience.acknowledgement,
      },
      412,
    );
  } catch {
    // Block the save if we cannot verify the audience or its acknowledgement.
    return jsonResponse(
      {
        error:
          "Could not verify who will see your edits. Your draft is not saved. Try again.",
      },
      503,
    );
  }
}
