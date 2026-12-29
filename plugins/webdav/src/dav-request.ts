import type {
  CommentActRequest,
  CommentActResponse,
  CommentListRequest,
  CommentListResponse,
  ConnectedBrains,
  EntryLinkResolution,
  EntrySearchAcrossBrainsResponse,
  PublishRequest,
  PublishRequestResponse,
  RecordConflictRequest,
  ResolveConflictRequest,
  AuthAppPasswordGrant,
} from "@brains/contracts";
import type { AskDeps } from "./dav-ask";
import type { MountBases } from "./dav-mounts";
import type { KeptStore } from "./dav-kept";
import type { DavWrites, MountView, WriteDeps } from "./dav-write-deps";
import {
  isScratchName,
  type ScratchFile,
  type ScratchStore,
} from "./dav-scratch";
import type { CleanupGuard } from "./dav-cleanups";
import type { SaveHold, SaveHolds } from "./dav-holds";
import type { LockStore } from "./dav-locks";
import type { ChangeFeed } from "./dav-changes";
import type { VaultShapeSource } from "./dav-shapes";
import {
  contentTypeOf,
  type DavFile,
  type DavNode,
  type DavReader,
  type DavTree,
  type GroupRecords,
} from "./dav-tree";

export interface DavRoutesOptions {
  /** Where the drive is mounted, without a trailing slash: `/dav`. */
  basePath: string;
  /** The name a client shows when it asks for the app password. */
  realm: string;
  reader: DavReader;
  writes: DavWrites;
  /** The person behind a request's app password, if it carries a valid one. */
  resolveAppPassword: (
    request: Request,
  ) => Promise<AuthAppPasswordGrant | undefined>;
  /**
   * The records kept for a person's groups, asked at each request; a drive
   * without it shows a person what their role reads.
   */
  groupRecords?: GroupRecords;
  /** Milliseconds since the epoch; the clock temporary files age by. */
  now?: () => number;
  /** Where a person's `.obsidian` outlives the process; memory when not given. */
  kept?: KeptStore;
  /** The versions mounts hold; kept in memory when not given. */
  mounts?: MountBases;
  /**
   * Keep a losing save as a conflict, answering the id of the conflict that
   * keeps it; nothing holds one when not given, or when it answers undefined.
   */
  recordConflict?: (
    request: RecordConflictRequest,
  ) => Promise<string | undefined>;
  /** Whether a conflict still waits to be resolved; taken as yes when not given. */
  conflictPending?: (conflictId: string) => Promise<boolean>;
  /**
   * Settle a conflict as a person, answering why not when it is refused;
   * nothing settles one when not given, or when it answers undefined.
   */
  resolveConflict?: (
    request: ResolveConflictRequest,
  ) => Promise<{ resolved: true } | { message: string } | undefined>;
  /**
   * Publish an entry now as a person, answering why not when the pipeline
   * refuses; nothing publishes when not given, or when it answers undefined.
   */
  publish?: (
    request: PublishRequest,
  ) => Promise<PublishRequestResponse | { message: string } | undefined>;
  /**
   * The threads of comments on an entry, as a person may read them,
   * answering why not when the keeper of comments refuses; nothing keeps
   * comments when not given, or when it answers undefined.
   */
  comments?: (
    request: CommentListRequest,
  ) => Promise<CommentListResponse | { message: string } | undefined>;
  /** What a person does with comments: open a thread, answer, resolve. */
  commentAct?: (
    request: CommentActRequest,
  ) => Promise<CommentActResponse | { message: string } | undefined>;
  /** One turn with the brain's agent, for a sync client's person. */
  ask?: AskDeps["ask"];
  /** Their yes or no to a change the agent waits to make. */
  confirmAsk?: AskDeps["confirmAsk"];
  /** The brain's types, as a sync client writes templates, fileClasses and bases from them. */
  shapes?: VaultShapeSource;
  /** Which types changed, for sync clients that wait to be told. */
  changes?: ChangeFeed;
  /**
   * Search the brains this brain is connected with for the words a person
   * typed, or a note's title and opening for what they hold near it;
   * nothing is asked of other brains when not given, or when it
   * answers undefined.
   */
  searchBrains?: (
    request: SearchBrainsRequest,
  ) => Promise<EntrySearchAcrossBrainsResponse | undefined>;
  /**
   * The brains a person may link to, as they may see them; none when not
   * given, or when it answers undefined.
   */
  connectedBrains?: (request: {
    userPermissionLevel: AuthAppPasswordGrant["principal"]["permissionLevel"];
  }) => Promise<ConnectedBrains["brains"] | undefined>;
  /**
   * Where the entry another brain's address names is, for a person following
   * a link to it, at their level, and whether their editor can show an
   * entry's text; taken as not answering when not given, or when it answers
   * undefined.
   */
  resolveEntryLink?: (request: {
    address: string;
    userPermissionLevel: AuthAppPasswordGrant["principal"]["permissionLevel"];
    readable: boolean;
  }) => Promise<EntryLinkResolution | undefined>;
}

/** What a person's search across brains asks: the words, and which brains. */
export interface SearchBrainsRequest {
  query: string;
  limit: number;
  /** Every connected brain, or those of them named by domain. */
  brains: "all" | string[];
  /** The person's level here. */
  userPermissionLevel: AuthAppPasswordGrant["principal"]["permissionLevel"];
}

export interface DavPath {
  /** Decoded names below the mount. */
  segments: string[];
  /** A trailing slash asks for a folder; a file never answers to one. */
  asFolder: boolean;
}

export interface DavRequest {
  request: Request;
  grant: AuthAppPasswordGrant;
  /** The files this person has: their role's, and their groups' records. */
  tree: DavTree;
  /**
   * The files their role alone reads. What hands an entry to something else
   * (the agent, other brains, publishing, comments) finds it here: a
   * group's record is read and saved on the drive and goes nowhere from it.
   */
  roleTree: DavTree;
  /**
   * The request is a sync client's (`X-Brain-Sync: 1`): it keeps its own
   * copy and wants the stored version at once, so no save is held back for
   * it, and a save is answered with the version the brain stored.
   */
  sync: boolean;
  /** Undefined when the request path names nothing on the drive. */
  path: DavPath | undefined;
}

export interface DavServer {
  options: DavRoutesOptions;
  mounts: MountBases;
  scratch: ScratchStore;
  locks: LockStore;
  cleanups: CleanupGuard;
  holds: SaveHolds;
}

/** Whether a lock on a path lets this request write to it. */
export function permitted(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
): boolean {
  return server.locks.permits(
    segments,
    dav.grant.principal.userId,
    dav.request.headers.get("if"),
  );
}

/** The temporary file a path names for this person, if it holds one. */
export function scratchAt(
  server: DavServer,
  dav: DavRequest,
): ScratchFile | undefined {
  const { path } = dav;
  return path && !path.asFolder && isScratchPath(path.segments)
    ? server.scratch.get(dav.grant.principal.userId, path.segments)
    : undefined;
}

/**
 * Whether a path is a temporary item and never an entity: its name is an
 * editor's own, or it lies in a hidden folder. A desktop keeps its own
 * housekeeping there (`.Trashes`, `.TemporaryItems`, `.Spotlight-V100`),
 * whatever the files inside are called.
 */
export function isScratchPath(segments: string[]): boolean {
  const name = segments[segments.length - 1];
  return name !== undefined && (isHiddenPath(segments) || isScratchName(name));
}

export function isHiddenPath(segments: string[]): boolean {
  return segments.some((segment) => segment.startsWith("."));
}

export async function nodeAt(
  server: DavServer,
  dav: DavRequest,
): Promise<DavNode | undefined> {
  if (!dav.path) return undefined;
  const node = await dav.tree.resolve(dav.path.segments);
  if (node) return node.kind === "file" && dav.path.asFolder ? undefined : node;
  const awaited = dav.path.asFolder
    ? undefined
    : awaitedFile(server, dav, dav.path.segments);
  if (awaited) return awaited;
  // A folder this person made and has not saved into yet.
  return server.scratch.hasFolder(dav.grant.principal.userId, dav.path.segments)
    ? { kind: "folder", segments: dav.path.segments }
    : undefined;
}

/**
 * The new file this request's app password sent empty and has not written
 * yet, for a path without an entity. It is shown to nobody else.
 */
export function awaitedFile(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
): DavFile | undefined {
  if (dav.sync) return undefined;
  const hold = server.holds.get(dav.grant.appPasswordId, segments);
  if (!hold || hold.storedHash !== undefined) return undefined;
  return {
    kind: "file",
    segments,
    size: hold.bytes.byteLength,
    contentType: contentTypeOf(segments[segments.length - 1] ?? ""),
    etag: hold.etag,
    modified: hold.savedAt,
    open: async () => hold.bytes,
  };
}

/** Whether a folder is there for this person: real, or one they made. */
export async function folderExists(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
): Promise<boolean> {
  return (
    segments.length === 0 ||
    server.scratch.hasFolder(dav.grant.principal.userId, segments) ||
    (await dav.tree.resolve(segments))?.kind === "folder"
  );
}

/**
 * The save this request's app password is shown for a file instead of the
 * stored version, while it lasts: until the entity changes again, or the
 * conflict that keeps the save is resolved.
 */
export async function liveHold(
  server: DavServer,
  dav: DavRequest,
  node: DavNode,
): Promise<SaveHold | undefined> {
  if (node.kind !== "file" || dav.sync) return undefined;
  const mount = dav.grant.appPasswordId;
  const hold = server.holds.get(mount, node.segments);
  if (!hold) return undefined;
  const { conflictPending } = server.options;
  const pending =
    hold.conflictId === undefined ||
    conflictPending === undefined ||
    (await conflictPending(hold.conflictId));
  const kept =
    hold.storedHash === undefined ? hold.etag : `"${hold.storedHash}"`;
  if (pending && node.etag === kept) return hold;
  server.holds.release(mount, node.segments);
  return undefined;
}

/**
 * The version a write names. The ETag of a held save stands for the version
 * that save was made over, which is the mount's base: it is never taken for
 * the stored version it differs from.
 */
export async function namedVersion(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
): Promise<string | null> {
  const ifMatch = dav.request.headers.get("if-match");
  if (ifMatch === null) return null;
  if (dav.sync) return ifMatch;
  if (!server.holds.get(dav.grant.appPasswordId, segments)) return ifMatch;
  const node =
    (await dav.tree.resolve(segments)) ?? awaitedFile(server, dav, segments);
  const hold = node ? await liveHold(server, dav, node) : undefined;
  return hold?.etag === ifMatch ? null : ifMatch;
}

/** What this request's mount holds of the file the request names. */
export function mountView(server: DavServer, dav: DavRequest): MountView {
  const mount = dav.grant.appPasswordId;
  const path = (dav.path?.segments ?? []).join("/");
  return {
    base: () => server.mounts.get(mount, path),
    held: (hash) => server.mounts.held(mount, path, hash),
    awaitsContent: () => server.mounts.awaitsContent(mount, path),
    conflictKept: (base, kept) =>
      server.mounts.conflictKept(mount, path, base, kept),
    forget: () => server.mounts.forget(mount, path),
  };
}

export function writeDeps(server: DavServer, dav: DavRequest): WriteDeps {
  let groupNames: Promise<string[]> | undefined;
  return {
    memberGroupNames: () =>
      (groupNames ??=
        server.options.groupRecords?.memberGroupNames(dav.grant.principal) ??
        Promise.resolve([])),
    tree: dav.tree,
    reader: server.options.reader,
    writes: server.options.writes,
    mount: mountView(server, dav),
    keptForGroup: async (address) =>
      Boolean(
        await server.options.groupRecords?.kept(dav.grant.principal, address),
      ),
    recordConflict: async (request) => server.options.recordConflict?.(request),
    folderExists: (segments) => folderExists(server, dav, segments),
  };
}

/** A request body of at most `max` bytes, or nothing when it is larger. */
export async function readBody(
  request: Request,
  max: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > max) {
    return undefined;
  }
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  // Leaving the loop early cancels the stream: nothing more is pulled.
  for await (const chunk of request.body) {
    total += chunk.byteLength;
    if (total > max) return undefined;
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The decoded names a URL path holds below the mount. */
export function pathBelow(
  basePath: string,
  pathname: string,
): DavPath | undefined {
  if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) {
    return undefined;
  }
  const rest = pathname.slice(basePath.length + 1);
  if (rest === "") return { segments: [], asFolder: true };

  const asFolder = rest.endsWith("/");
  const names = (asFolder ? rest.slice(0, -1) : rest).split("/");
  const segments = names.map(decodeSegment);
  return segments.every(
    (segment) =>
      segment !== undefined && segment !== "" && !/[/\\\0]/.test(segment),
  )
    ? {
        segments: segments.filter((segment) => segment !== undefined),
        asFolder,
      }
    : undefined;
}

/** Where a `Destination` header points, when that is on this drive. */
export function destinationPath(
  basePath: string,
  request: Request,
  header: string,
): DavPath | undefined {
  const requested = new URL(request.url);
  const destination = URL.canParse(header, requested)
    ? new URL(header, requested)
    : undefined;
  if (destination?.host !== requested.host) return undefined;
  const path = pathBelow(basePath, destination.pathname);
  return path && !path.asFolder && path.segments.length > 0 ? path : undefined;
}

function decodeSegment(name: string): string | undefined {
  try {
    return decodeURIComponent(name);
  } catch {
    // Not valid percent-encoding: the path names nothing.
    return undefined;
  }
}
