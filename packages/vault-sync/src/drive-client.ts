import { z } from "@brains/utils/zod";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { httpUrlSchema } from "@brains/utils/http-url";
import { bytesOf, textOf } from "./hash";
import { vaultShapesSchema, type VaultShape } from "./shapes";

/** The first brain release with the drive's sync endpoints. */
export const MIN_BRAIN_VERSION = "0.2.0-alpha.769";

/** One HTTP exchange, as Obsidian's `requestUrl`, `fetch` and a test all make it. */
export interface HttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: Uint8Array;
}

export interface HttpResponse {
  status: number;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body: Uint8Array;
}

/** Send a request; throws only when the brain cannot be reached. */
export type HttpFetch = (request: HttpRequest) => Promise<HttpResponse>;

/** The brain could not be reached: nothing was changed by this request. */
export class DriveOfflineError extends Error {
  constructor(cause: unknown) {
    super("The brain cannot be reached", { cause });
    this.name = "DriveOfflineError";
  }
}

/**
 * The brain is there but not answering for now: a gateway or the brain
 * itself said so (502, 503, 504, 429), as during a deploy. Nothing was
 * changed by this request; it is tried again later.
 */
export class DriveUnavailableError extends Error {
  constructor(status: number) {
    super(`The brain is not answering for now (${status})`);
    this.name = "DriveUnavailableError";
  }
}

const UNAVAILABLE: ReadonlySet<number> = new Set([429, 502, 503, 504]);

type RelatedEntrySchema = z.ZodObject<{
  path: z.ZodString;
  title: z.ZodString;
  entityType: z.ZodString;
  distance: z.ZodNumber;
}>;

const relatedEntrySchema: RelatedEntrySchema = z.object({
  /** The entry's file, as a path below the drive's root. */
  path: z.string().min(1),
  title: z.string(),
  entityType: z.string().min(1),
  /** How far it is from the entry asked about; nearer is smaller. */
  distance: z.number(),
});

/** An entry the brain holds near another. */
export type RelatedEntry = z.output<RelatedEntrySchema>;

type FoundEntrySchema = z.ZodObject<{
  path: z.ZodString;
  title: z.ZodString;
  entityType: z.ZodString;
  score: z.ZodNumber;
  excerpt: z.ZodString;
}>;

const foundEntrySchema: FoundEntrySchema = z.object({
  /** The entry's file, as a path below the drive's root. */
  path: z.string().min(1),
  title: z.string(),
  entityType: z.string().min(1),
  /** How well it matches; higher is better. */
  score: z.number(),
  /** Where in its text it matched. */
  excerpt: z.string(),
});

/** An entry a search of the brain found. */
export type FoundEntry = z.output<FoundEntrySchema>;

type OtherBrainFoundSchema = z.ZodObject<{
  brain: z.ZodString;
  results: z.ZodArray<
    z.ZodObject<{
      address: z.ZodString;
      title: z.ZodString;
      excerpt: z.ZodOptional<z.ZodString>;
      url: z.ZodOptional<z.ZodString>;
      score: z.ZodNumber;
    }>
  >;
}>;

const otherBrainFoundSchema: OtherBrainFoundSchema = z.object({
  /** The brain's domain. */
  brain: z.string().min(1),
  results: z.array(
    z.object({
      /** The entry's address: `@brain/type/id`. */
      address: z.string().min(1),
      title: z.string(),
      /** Where in its text it matched. */
      excerpt: z.string().optional(),
      /** Its page, when it has one. */
      url: z.string().optional(),
      score: z.number(),
    }),
  ),
});

/** What another brain found, each entry by its address. */
export type OtherBrainFound = z.output<OtherBrainFoundSchema>;

const searchAnswerSchema: z.ZodObject<{
  results: z.ZodArray<FoundEntrySchema>;
  others: z.ZodOptional<z.ZodArray<OtherBrainFoundSchema>>;
  notAnswering: z.ZodOptional<z.ZodArray<z.ZodString>>;
  busy: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  results: z.array(foundEntrySchema),
  /** Each other brain that answered a search across brains. */
  others: z.array(otherBrainFoundSchema).optional(),
  /** The brains that did not answer in time. */
  notAnswering: z.array(z.string()).optional(),
  /** The brains past their limits, by their own say. */
  busy: z.array(z.string()).optional(),
});

/** What a search of the brain found, and of the brains it is connected with when they were asked. */
export type DriveSearchAnswer = z.output<typeof searchAnswerSchema>;

type LinkableBrainSchema = z.ZodObject<{
  domain: z.ZodString;
  name: z.ZodString;
}>;

const linkableBrainSchema: LinkableBrainSchema = z.object({
  /** The brain's domain, as a link names it: `[[@yeehaa.io/…]]`. */
  domain: z.string().min(1),
  /** The name the brain is shown under. */
  name: z.string(),
});

/** A brain this one is connected with, which a note may link to. */
export type LinkableBrain = z.output<LinkableBrainSchema>;

const brainsAnswerSchema: z.ZodObject<{
  brains: z.ZodArray<LinkableBrainSchema>;
}> = z.object({ brains: z.array(linkableBrainSchema) });

type EntryLinkAnswerSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      title: z.ZodString;
      url: z.ZodURL;
      stale: z.ZodOptional<z.ZodBoolean>;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"copy">;
      title: z.ZodString;
      path: z.ZodString;
      copyId: z.ZodString;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"shared">;
      title: z.ZodString;
      text: z.ZodString;
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-answering"> }>,
  ]
>;

const entryLinkAnswerSchema: EntryLinkAnswerSchema = z.discriminatedUnion(
  "status",
  [
    z.object({
      status: z.literal("found"),
      title: z.string(),
      /** Only a web page: the editor opens it. */
      url: httpUrlSchema,
      /** The page the brain last gave: it did not answer now. */
      stale: z.boolean().optional(),
    }),
    z.object({
      status: z.literal("copy"),
      title: z.string(),
      /** The copy's file in the vault: `@brain/type/id.md`. */
      path: z.string(),
      /** The copy's id on the brain. */
      copyId: z.string(),
    }),
    z.object({
      status: z.literal("shared"),
      title: z.string(),
      /** The owner's signed document, to read, never to edit. */
      text: z.string(),
    }),
    z.object({ status: z.literal("not-found") }),
    z.object({ status: z.literal("not-answering") }),
  ],
);

/**
 * Where another brain's entry is: its title and page, a copy the brain
 * holds, the text of an entry shared with the brain, that the brain shows
 * no such entry, or that it did not answer.
 */
export type EntryLinkAnswer = z.output<EntryLinkAnswerSchema>;

const relatedAnswerSchema: z.ZodObject<{
  related: z.ZodArray<RelatedEntrySchema>;
  indexed: z.ZodDefault<z.ZodBoolean>;
  others: z.ZodOptional<z.ZodArray<OtherBrainFoundSchema>>;
  notAnswering: z.ZodOptional<z.ZodArray<z.ZodString>>;
  busy: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  related: z.array(relatedEntrySchema),
  /** False from a brain that keeps no index of meaning: it has nothing to measure by. */
  indexed: z.boolean().default(true),
  /** Each other brain that answered, when they were asked. */
  others: z.array(otherBrainFoundSchema).optional(),
  /** The brains that did not answer in time. */
  notAnswering: z.array(z.string()).optional(),
  /** The brains past their limits, by their own say. */
  busy: z.array(z.string()).optional(),
});

/**
 * What the brain holds nearest to a file, and what the brains it is
 * connected with hold near it when they were asked.
 */
export type DriveRelatedAnswer = z.output<typeof relatedAnswerSchema>;

const publishedSchema: z.ZodObject<{
  published: z.ZodLiteral<true>;
  url: z.ZodOptional<z.ZodString>;
}> = z.object({
  published: z.literal(true),
  /** Where it is published, when the brain says. */
  url: z.string().optional(),
});

/** What the brain answered to "publish this". */
export type PublishOutcome =
  | { status: "published"; url?: string }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it could be asked. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };

/**
 * A passage of an entry, kept by its words so it is found again after the
 * entry changed: the words, and what stood directly before and after them.
 */
export interface CommentPassage {
  quote: string;
  before: string;
  after: string;
}

const commentPassageSchema: z.ZodType<CommentPassage, CommentPassage> =
  z.object({
    quote: z.string().min(1),
    before: z.string(),
    after: z.string(),
  });

/** Who did something and when, by the name they had then. */
export interface CommentMark {
  /** Their user id. */
  by: string;
  name: string;
  at: string;
}

const commentMarkShape = {
  by: z.string().min(1),
  name: z.string(),
  at: z.string(),
};

/** One thing said in a thread. */
export interface CommentRemark extends CommentMark {
  text: string;
}

/** A thread: a passage of an entry and what was said about it. */
export interface CommentThread {
  id: string;
  /** The entry it is about. */
  entityType: string;
  entityId: string;
  passage: CommentPassage;
  /** When it was opened. Its first remark says by whom. */
  created: string;
  /** Who resolved it, while it is resolved. */
  resolved?: CommentMark | undefined;
  /**
   * While the brain suggests it and nobody has added it to the comments:
   * where the remarks were said, by the name people know the place under.
   */
  proposed?: { place?: string | undefined } | undefined;
  /** Oldest first; never empty. */
  remarks: CommentRemark[];
}

const commentThreadSchema: z.ZodType<CommentThread, CommentThread> = z.object({
  id: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  passage: commentPassageSchema,
  created: z.string(),
  resolved: z.object(commentMarkShape).optional(),
  proposed: z.object({ place: z.string().optional() }).optional(),
  remarks: z.array(z.object({ ...commentMarkShape, text: z.string() })).min(1),
});

const commentsAnswerSchema: z.ZodType<
  { threads: CommentThread[]; proposals: CommentThread[] },
  { threads: CommentThread[]; proposals?: CommentThread[] | undefined }
> = z.object({
  threads: z.array(commentThreadSchema),
  // A brain from before it suggested comments answers without them.
  proposals: z.array(commentThreadSchema).default([]),
});

const commentActAnswerSchema: z.ZodType<{
  thread?: CommentThread | undefined;
}> = z.object({ thread: commentThreadSchema.optional() });

/**
 * What a person does with the comments on the entry a file is:
 * - `open`: a new thread on a passage of it, with its first remark;
 * - `answer`: one more remark in a thread;
 * - `resolve` and `reopen`;
 * - `attach`: the thread is about another passage from now on;
 * - `remove`: the thread is gone; for whoever opened it, or an admin;
 * - `accept`: what the brain suggested is a thread from now on;
 * - `dismiss`: what the brain suggested is gone.
 */
export type CommentAction =
  | { act: "open"; passage: CommentPassage; text: string }
  | { act: "answer"; threadId: string; text: string }
  | { act: "resolve"; threadId: string }
  | { act: "reopen"; threadId: string }
  | { act: "attach"; threadId: string; passage: CommentPassage }
  | { act: "remove"; threadId: string }
  | { act: "accept"; threadId: string }
  | { act: "dismiss"; threadId: string };

/** What the brain answered to "the comments on this file". */
export type CommentsOutcome =
  /** The threads, and what the brain suggests as threads for this person. */
  | { status: "ok"; threads: CommentThread[]; proposals: CommentThread[] }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it kept comments. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };

/** What the brain answered to one thing done with comments. */
export type CommentOutcome =
  /** The thread as it is now; none once it is removed or dismissed. */
  | { status: "ok"; thread?: CommentThread }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it kept comments. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };

type AskSourceSchema = z.ZodObject<{
  title: z.ZodString;
  path: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  address: z.ZodCatch<z.ZodOptional<z.ZodString>>;
  excerpt: z.ZodOptional<z.ZodString>;
}>;

const askSourceSchema: AskSourceSchema = z.object({
  title: z.string(),
  /** Its file, as a path below the drive's root, when the brain names one. */
  path: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  /**
   * Its entry's address when it is another brain's: `@yeehaa.io/post/x`.
   * One that is not such an address is left out, and the source kept.
   */
  address: z
    .string()
    .refine((written) => parseEntryAddress(written)?.brain !== undefined)
    .optional()
    .catch(undefined),
  excerpt: z.string().optional(),
});

/** A source of an answer: a file, an address, or just a name. */
export type AskSource = z.output<AskSourceSchema>;

type AskConfirmationSchema = z.ZodObject<{
  id: z.ZodString;
  summary: z.ZodString;
  preview: z.ZodOptional<z.ZodString>;
}>;

const askConfirmationSchema: AskConfirmationSchema = z.object({
  id: z.string().min(1),
  summary: z.string(),
  preview: z.string().optional(),
});

/** A change the brain waits to make until the person says yes or no. */
export type AskConfirmation = z.output<AskConfirmationSchema>;

type AskTurnSchema = z.ZodObject<{
  conversation: z.ZodString;
  text: z.ZodString;
  error: z.ZodOptional<z.ZodString>;
  sources: z.ZodArray<AskSourceSchema>;
  confirmations: z.ZodArray<AskConfirmationSchema>;
}>;

const askTurnSchema: AskTurnSchema = z.object({
  /** The conversation it was in, to name for the next question. */
  conversation: z.string().min(1),
  text: z.string(),
  /** Set when the turn failed in the brain. */
  error: z.string().optional(),
  sources: z.array(askSourceSchema),
  confirmations: z.array(askConfirmationSchema),
});

/** What the brain answered to one question or one yes-or-no. */
export type AskTurn = z.output<AskTurnSchema>;

/** What came back from asking the brain. */
export type AskOutcome =
  | { status: "ok"; turn: AskTurn }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it could be asked. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };

/** The app password is wrong, revoked or expired. */
export class DriveAuthError extends Error {
  constructor() {
    super("The brain did not accept the app password");
    this.name = "DriveAuthError";
  }
}

/** The address answers, but has no drive there. */
export class DriveMissingError extends Error {
  constructor(status: number) {
    super(`No drive answers at this address (${status})`);
    this.name = "DriveMissingError";
  }
}

/** One file or folder the drive lists. */
export interface DriveEntry {
  /** Below the drive's root, `/`-separated, without a trailing slash. */
  path: string;
  folder: boolean;
  /** The version, quoted as the drive sends it. */
  etag?: string | undefined;
}

export interface DriveFile {
  bytes: Uint8Array;
  etag: string | undefined;
}

export interface PutOptions {
  /** Save only over this version. */
  ifMatch?: string | undefined;
  /** Save only when there is no file at the path yet. */
  ifAbsent?: boolean | undefined;
  /** When the save loses, keep it as a conflict in the brain. */
  keepAsConflict?: boolean | undefined;
}

export interface PutResult {
  status: number;
  /** The version the brain holds after the save. */
  etag: string | undefined;
  stored: "as-sent" | "other-form" | "conflict" | undefined;
  /** The conflict a losing save was kept as. */
  conflictId: string | undefined;
  /** Why a save was refused, as the brain said it. */
  message: string;
}

export interface DriveCredentials {
  /** The brain's address, as the person typed it. */
  address: string;
  username: string;
  password: string;
}

/** The drive's address for a brain's address: `<origin>/dav/`. */
export function driveUrl(address: string): URL {
  const trimmed = address.trim().replace(/\/+$/, "");
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const url = new URL(withScheme);
  url.pathname = `${url.pathname.replace(/\/+$/, "").replace(/\/dav$/, "")}/dav/`;
  url.search = "";
  url.hash = "";
  return url;
}

function basicAuth(username: string, password: string): string {
  const binary = [...bytesOf(`${username}:${password}`)]
    .map((byte) => String.fromCharCode(byte))
    .join("");
  return `Basic ${btoa(binary)}`;
}

type DriveChangesSchema = z.ZodUnion<
  readonly [
    z.ZodObject<{ cursor: z.ZodString; reset: z.ZodLiteral<true> }>,
    z.ZodObject<{ cursor: z.ZodString; types: z.ZodArray<z.ZodString> }>,
  ]
>;

/** What the drive answers at `.brain/changes`. */
export const driveChangesSchema: DriveChangesSchema = z.union([
  z.object({ cursor: z.string().min(1), reset: z.literal(true) }),
  z.object({ cursor: z.string().min(1), types: z.array(z.string()) }),
]);

export type DriveChanges = z.output<DriveChangesSchema>;

/** Text read as JSON, or nothing when it is not JSON. */
export function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: the caller's schema refuses undefined.
    return undefined;
  }
}

/** Path segments as they go into a URL; `(` and `)` too, for Markdown. */
export function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(/\(/g, "%28").replace(/\)/g, "%29"),
    )
    .join("/");
}

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function unescapeXml(value: string): string {
  return value.replace(
    /&(amp|lt|gt|quot|apos);/g,
    (entity) => XML_ENTITIES[entity] ?? entity,
  );
}

function elementText(xml: string, name: string): string | undefined {
  const match = new RegExp(
    `<(?:[A-Za-z]+:)?${name}>([\\s\\S]*?)</(?:[A-Za-z]+:)?${name}>`,
  ).exec(xml);
  return match?.[1] === undefined ? undefined : unescapeXml(match[1]);
}

/** The entries of a 207 Multi-Status answer, below the drive's root. */
export function parseMultistatus(xml: string, rootPath: string): DriveEntry[] {
  const responses = xml.match(
    /<(?:[A-Za-z]+:)?response>[\s\S]*?<\/(?:[A-Za-z]+:)?response>/g,
  );
  return (responses ?? []).flatMap((response): DriveEntry[] => {
    const href = elementText(response, "href");
    if (href === undefined) return [];
    const pathname = href.startsWith("http") ? new URL(href).pathname : href;
    if (!pathname.startsWith(rootPath)) return [];
    const path = pathname
      .slice(rootPath.length)
      .replace(/\/$/, "")
      .split("/")
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment))
      .join("/");
    const folder = /<(?:[A-Za-z]+:)?collection\s*\/>/.test(response);
    const etag = elementText(response, "getetag");
    return [{ path, folder, ...(etag !== undefined && { etag }) }];
  });
}

/**
 * What an answer other than "done" says: a brain from before the call
 * (it answers any unknown path), the brain's own sentence on why not, or
 * nothing that could be read.
 */
function refusalOf(
  response: HttpResponse,
):
  | { status: "refused"; reason: string }
  | { status: "unsupported" }
  | { status: "unavailable" } {
  if (response.status === 404 || response.status === 405) {
    return { status: "unsupported" };
  }
  const reason = textOf(response.body).trim();
  return response.status < 500 && reason !== ""
    ? { status: "refused", reason }
    : { status: "unavailable" };
}

/**
 * The brain's drive as a sync client uses it: every request names itself a
 * sync client (`X-Brain-Sync`), so the drive answers with what it stores.
 */
export class DriveClient {
  private readonly root: URL;
  private readonly authorization: string;
  private readonly fetch: HttpFetch;

  constructor(credentials: DriveCredentials, fetch: HttpFetch) {
    this.root = driveUrl(credentials.address);
    this.authorization = basicAuth(credentials.username, credentials.password);
    this.fetch = fetch;
  }

  /** The brain's address, for links into it. */
  get origin(): string {
    return this.root.origin;
  }

  private async send(
    method: string,
    path: string,
    headers: Record<string, string> = {},
    body?: Uint8Array,
    query?: Record<string, string>,
  ): Promise<HttpResponse> {
    const target = new URL(encodePath(path), this.root);
    for (const [name, value] of Object.entries(query ?? {})) {
      target.searchParams.set(name, value);
    }
    const url = target.toString();
    const response = await this.fetch({
      url,
      method,
      headers: {
        Authorization: this.authorization,
        "X-Brain-Sync": "1",
        ...headers,
      },
      ...(body !== undefined && { body }),
    }).catch((error: unknown) => {
      throw new DriveOfflineError(error);
    });
    if (response.status === 401) throw new DriveAuthError();
    if (UNAVAILABLE.has(response.status)) {
      throw new DriveUnavailableError(response.status);
    }
    return response;
  }

  /** The files and folders directly inside a folder; "" is the root. */
  async list(folder: string): Promise<DriveEntry[]> {
    const path = folder === "" ? "" : `${folder}/`;
    const response = await this.send("PROPFIND", path, { Depth: "1" });
    if (response.status !== 207) {
      if (folder === "") throw new DriveMissingError(response.status);
      throw new Error(`Listing ${folder} answered ${response.status}`);
    }
    return parseMultistatus(textOf(response.body), this.root.pathname).filter(
      (entry) => entry.path !== folder && entry.path !== "",
    );
  }

  /** Whether the app password may write, from an empty save it cannot make. */
  async check(): Promise<{ writable: boolean }> {
    await this.list("");
    // A read-only app password is refused before anything is looked at.
    const response = await this.send("PROPPATCH", "");
    return { writable: response.status !== 403 };
  }

  /**
   * The brain's types, as the vault writes templates, fileClasses and bases
   * from them; nothing from a brain whose drive does not describe them.
   */
  async vaultShapes(): Promise<VaultShape[] | undefined> {
    const response = await this.send("GET", ".brain/vault-shapes.json");
    if (response.status !== 200) return undefined;
    // Anything but the description (a proxy's page, say) is no description.
    const parsed = vaultShapesSchema.safeParse(jsonOf(textOf(response.body)));
    return parsed.success ? parsed.data.shapes : undefined;
  }

  /**
   * The entries the brain holds nearest to the entry at a path, closest
   * first; with `brains` (`all`, or a comma list of domains), what the
   * brains it is connected with hold near it too, asked with the note's
   * title and opening. `"unsupported"` from a brain from before it could
   * tell; nothing when what came back is no answer (a proxy's page, say).
   */
  async related(
    path: string,
    limit: number,
    options: { brains?: string | undefined } = {},
  ): Promise<DriveRelatedAnswer | "unsupported" | undefined> {
    const response = await this.send("GET", ".brain/related", {}, undefined, {
      path,
      limit: String(limit),
      ...(options.brains ? { brains: options.brains } : {}),
    });
    if (response.status === 404 || response.status === 405) {
      return "unsupported";
    }
    if (response.status !== 200) return undefined;
    const parsed = relatedAnswerSchema.safeParse(jsonOf(textOf(response.body)));
    return parsed.success ? parsed.data : undefined;
  }

  /**
   * Search the brain: by meaning where it keeps an index, else by words;
   * with `brains` (`all`, or a comma list of domains), the brains it is
   * connected with too. `"unsupported"` from a brain from before it could
   * be searched.
   */
  async search(
    query: string,
    limit: number,
    options: { brains?: string | undefined } = {},
  ): Promise<DriveSearchAnswer | "unsupported" | undefined> {
    const response = await this.send("GET", ".brain/search", {}, undefined, {
      q: query,
      limit: String(limit),
      ...(options.brains ? { brains: options.brains } : {}),
    });
    if (response.status === 404 || response.status === 405) {
      return "unsupported";
    }
    if (response.status !== 200) return undefined;
    const parsed = searchAnswerSchema.safeParse(jsonOf(textOf(response.body)));
    return parsed.success ? parsed.data : undefined;
  }

  /**
   * The brains the brain is connected with, which a note may link to.
   * `"unsupported"` from a brain from before it could tell; nothing when
   * what came back is no answer.
   */
  async brains(): Promise<LinkableBrain[] | "unsupported" | undefined> {
    const response = await this.send("GET", ".brain/brains");
    if (response.status === 404 || response.status === 405) {
      return "unsupported";
    }
    if (response.status !== 200) return undefined;
    const parsed = brainsAnswerSchema.safeParse(jsonOf(textOf(response.body)));
    return parsed.success ? parsed.data.brains : undefined;
  }

  /**
   * Where the entry another brain's address (`@brain/type/id`) names is.
   * The brain answers a 404 with a body for an entry shown nowhere, so a
   * bare 404 is a brain from before it could tell: `"unsupported"`. With
   * `readable`, the editor asking can show an entry's text, and is answered
   * with a copy held there or a shared entry's text too.
   */
  async resolve(
    address: string,
    options: { readable?: boolean } = {},
  ): Promise<EntryLinkAnswer | "unsupported" | undefined> {
    const response = await this.send("GET", ".brain/resolve", {}, undefined, {
      address,
      ...(options.readable && { readable: "1" }),
    });
    const parsed = entryLinkAnswerSchema.safeParse(
      jsonOf(textOf(response.body)),
    );
    if (response.status === 404 && parsed.data?.status === "not-found") {
      return parsed.data;
    }
    if (response.status === 404 || response.status === 405) {
      return "unsupported";
    }
    if (response.status !== 200) return undefined;
    return parsed.success ? parsed.data : undefined;
  }

  /** One of the brain's ask calls: a JSON body sent, a turn read back. */
  private async askCall(path: string, body: unknown): Promise<AskOutcome> {
    const response = await this.send(
      "POST",
      path,
      { "Content-Type": "application/json" },
      bytesOf(JSON.stringify(body)),
    );
    if (response.status === 404 || response.status === 405) {
      return { status: "unsupported" };
    }
    if (response.status === 200) {
      const parsed = askTurnSchema.safeParse(jsonOf(textOf(response.body)));
      return parsed.success
        ? { status: "ok", turn: parsed.data }
        : { status: "unavailable" };
    }
    const reason = textOf(response.body).trim();
    return response.status < 500 && reason !== ""
      ? { status: "refused", reason }
      : { status: "unavailable" };
  }

  /** Ask the brain a question, in a conversation and about a file when named. */
  ask(input: {
    question: string;
    conversation?: string;
    path?: string;
  }): Promise<AskOutcome> {
    return this.askCall(".brain/ask", input);
  }

  /** Say yes or no to a change the brain waits to make. */
  answerAsk(input: {
    conversation: string;
    approval: string;
    confirmed: boolean;
  }): Promise<AskOutcome> {
    return this.askCall(".brain/ask/confirm", input);
  }

  /** Ask the brain to publish the entry a file is, now. */
  async publish(path: string): Promise<PublishOutcome> {
    const response = await this.send(
      "POST",
      ".brain/publish",
      { "Content-Type": "application/json" },
      bytesOf(JSON.stringify({ path })),
    );
    if (response.status === 404 || response.status === 405) {
      return { status: "unsupported" };
    }
    if (response.status === 200) {
      const parsed = publishedSchema.safeParse(jsonOf(textOf(response.body)));
      if (!parsed.success) return { status: "unavailable" };
      const { url } = parsed.data;
      return { status: "published", ...(url !== undefined && { url }) };
    }
    const reason = textOf(response.body).trim();
    return response.status < 500 && reason !== ""
      ? { status: "refused", reason }
      : { status: "unavailable" };
  }

  /** The threads of comments on the entry a file is. */
  async comments(path: string): Promise<CommentsOutcome> {
    const response = await this.send("GET", ".brain/comments", {}, undefined, {
      path,
    });
    if (response.status === 200) {
      const parsed = commentsAnswerSchema.safeParse(
        jsonOf(textOf(response.body)),
      );
      return parsed.success
        ? { status: "ok", ...parsed.data }
        : { status: "unavailable" };
    }
    return refusalOf(response);
  }

  /**
   * Open a thread on a passage of the entry a file is, or do something with
   * a thread or with what the brain suggests as one. Only `open` needs the
   * file: every other action names its thread.
   */
  async commentAct(
    path: string | undefined,
    action: CommentAction,
  ): Promise<CommentOutcome> {
    const response = await this.send(
      "POST",
      ".brain/comments",
      { "Content-Type": "application/json" },
      bytesOf(JSON.stringify({ ...(path !== undefined && { path }), action })),
    );
    if (response.status === 200) {
      const parsed = commentActAnswerSchema.safeParse(
        jsonOf(textOf(response.body)),
      );
      if (!parsed.success) return { status: "unavailable" };
      const { thread } = parsed.data;
      return { status: "ok", ...(thread !== undefined && { thread }) };
    }
    return refusalOf(response);
  }

  /**
   * Whether the brain's drive answers a sync client: the endpoints this
   * plugin syncs through, there from the brain release `MIN_BRAIN_VERSION` names. An older
   * brain answers them as any unknown path. An address with no drive at all
   * is told apart: that throws, as a listing does.
   */
  async supportsSync(): Promise<boolean> {
    const response = await this.send("GET", ".brain/vault-shapes.json");
    if (response.status !== 404) return true;
    await this.list("");
    return false;
  }

  /**
   * What changed in the brain since a cursor. The brain holds the ask until
   * something changes or the wait is over. Nothing from a brain that has no
   * change feed.
   */
  async changes(
    since: string | undefined,
    waitSeconds: number,
  ): Promise<DriveChanges | undefined> {
    const response = await this.send("GET", ".brain/changes", {}, undefined, {
      ...(since !== undefined && { since }),
      wait: String(waitSeconds),
    });
    if (response.status === 404) return undefined;
    if (response.status !== 200) {
      throw new Error(`Asking for changes answered ${response.status}`);
    }
    return driveChangesSchema.parse(jsonOf(textOf(response.body)));
  }

  async get(path: string): Promise<DriveFile | undefined> {
    const response = await this.send("GET", path);
    if (response.status === 404) return undefined;
    if (response.status !== 200) {
      throw new Error(`Reading ${path} answered ${response.status}`);
    }
    return { bytes: response.body, etag: response.headers["etag"] };
  }

  async put(
    path: string,
    bytes: Uint8Array,
    options: PutOptions,
  ): Promise<PutResult> {
    const response = await this.send(
      "PUT",
      path,
      {
        ...(options.ifMatch !== undefined && { "If-Match": options.ifMatch }),
        ...(options.ifAbsent && { "If-None-Match": "*" }),
        ...(options.keepAsConflict && { "X-Brain-Keep": "conflict" }),
      },
      bytes,
    );
    const stored = response.headers["x-brain-stored"];
    return {
      status: response.status,
      etag: response.headers["etag"],
      stored:
        stored === "as-sent" || stored === "other-form" || stored === "conflict"
          ? stored
          : undefined,
      conflictId: response.headers["x-brain-conflict"],
      message: textOf(response.body).trim(),
    };
  }

  /** Delete only the version named; the status says what happened. */
  async delete(path: string, ifMatch: string): Promise<number> {
    return (await this.send("DELETE", path, { "If-Match": ifMatch })).status;
  }

  /**
   * Tell the brain a conflict is settled: its Inbox entry is dismissed. The
   * status says how it went; a brain from before this answers 404 or 405.
   */
  async settleConflict(conflictId: string): Promise<number> {
    return (await this.send("DELETE", `.brain/conflicts/${conflictId}`)).status;
  }

  /** Rename a file; the status and the brain's reason say what happened. */
  async move(
    from: string,
    to: string,
  ): Promise<{ status: number; message: string }> {
    const destination = new URL(encodePath(to), this.root).toString();
    const response = await this.send("MOVE", from, {
      Destination: destination,
      Overwrite: "F",
    });
    return { status: response.status, message: textOf(response.body).trim() };
  }
}
