import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import { memoryMountBases } from "./dav-mounts";
import { deleteEntityFile, renameNoteFile, saveEntityFile } from "./dav-saves";
import type { WriteOutcome } from "./dav-write-outcomes";
import { ScratchStore } from "./dav-scratch";
import { CleanupGuard } from "./dav-cleanups";
import { SaveHolds } from "./dav-holds";
import { LockStore, requestedLockSeconds } from "./dav-locks";
import { vaultShapes } from "./dav-shapes";
import { DavTree, NOTE_TYPE, type DavFile, type DavNode } from "./dav-tree";
import {
  davErrorXml,
  lockDiscoveryXml,
  propertiesAcceptedXml,
  type DavResourceProps,
} from "./dav-xml";
import {
  BRAIN_FOLDER,
  BRAINS_PATH,
  CHANGES_PATH,
  COMMENTS_PATH,
  RELATED_PATH,
  RESOLVE_PATH,
  SEARCH_PATH,
  VAULT_SHAPES_PATH,
  brainsAnswer,
  changesAnswer,
  commentsAnswer,
  post,
  relatedAnswer,
  resolveAnswer,
  searchAnswer,
  settleConflict,
  settledConflict,
} from "./dav-brain-calls";
import {
  awaitedFile,
  destinationPath,
  folderExists,
  isHiddenPath,
  isScratchPath,
  liveHold,
  mountView,
  namedVersion,
  nodeAt,
  pathBelow,
  permitted,
  readBody,
  scratchAt,
  writeDeps,
  type DavRequest,
  type DavRoutesOptions,
  type DavServer,
} from "./dav-request";
import {
  XML_TYPE,
  challenge,
  encodePath,
  folderHasNoContent,
  forbidden,
  inert,
  locked,
  multistatus,
  noContent,
  nodeProps,
  notFound,
  preconditionFailed,
  scratchEtag,
  scratchProps,
  scratchWritten,
  written,
} from "./dav-responses";

const READ_METHODS = ["OPTIONS", "GET", "HEAD", "PROPFIND"] as const;
const WRITE_METHODS = [
  "POST",
  "PUT",
  "DELETE",
  "MOVE",
  "COPY",
  "PROPPATCH",
  "MKCOL",
  "LOCK",
  "UNLOCK",
] as const;
const METHODS = [...READ_METHODS, ...WRITE_METHODS] as const;
type DavMethod = (typeof METHODS)[number];
/**
 * What the host lets through to a save, far over what the drive accepts: the
 * drive has to see a save it refuses, so the removal a client may send after
 * it does not take the file that is there. It reads no more than its limit.
 */
const PUT_MAX_BODY_BYTES = 128 * 1024 * 1024;
/** What a WebDAV client is told it may do: the POST is not WebDAV's. */
const ALLOW = METHODS.filter((method) => method !== "POST").join(", ");

/**
 * A WebDAV class 2 server (RFC 4918) over a brain's entities: browse with
 * PROPFIND, read with GET and HEAD, save with PUT, remove with DELETE. Each
 * method is its own prefix route; the routes are public to the host and
 * authenticate every request themselves, with an app password.
 */
export function createDavRoutes(
  options: DavRoutesOptions,
): WebRouteDefinition[] {
  const server: DavServer = {
    options,
    mounts: options.mounts ?? memoryMountBases(options.now),
    scratch: new ScratchStore(options.now, options.kept),
    locks: new LockStore(options.now),
    cleanups: new CleanupGuard(options.now),
    holds: new SaveHolds(options.now),
  };
  const handlers: Record<
    Exclude<DavMethod, "OPTIONS">,
    (server: DavServer, dav: DavRequest) => Promise<Response>
  > = {
    GET: (davServer, dav) => read(davServer, dav, true),
    HEAD: (davServer, dav) => read(davServer, dav, false),
    PROPFIND: propfind,
    POST: post,
    PUT: put,
    DELETE: remove,
    MOVE: move,
    // Copying an entity would create one.
    COPY: async () => forbidden("The drive does not copy files"),
    PROPPATCH: patchProperties,
    MKCOL: makeFolder,
    LOCK: lock,
    UNLOCK: unlock,
  };

  return METHODS.map((method): WebRouteDefinition => ({
    path: options.basePath,
    match: "prefix",
    method,
    // Admitted by the host; authenticated here.
    public: true,
    ...(method === "PUT" ? { maxBodyBytes: PUT_MAX_BODY_BYTES } : {}),
    handler: async (request): Promise<Response> => {
      // Clients probe with OPTIONS before they have asked for a password.
      if (method === "OPTIONS") return inert(optionsResponse());

      const grant = await options.resolveAppPassword(request);
      if (!grant) return inert(challenge(options.realm));
      if (isWriteMethod(method) && grant.access !== "write") {
        return inert(forbidden("This app password is read-only"));
      }

      const sync = request.headers.get("x-brain-sync")?.trim() === "1";
      const scope = permissionToVisibilityScope(
        grant.principal.permissionLevel,
      );
      // Asked at every request, so leaving a group ends at the next one.
      const keptTargets = await options.groupRecords?.keptTargets(
        grant.principal,
      );
      const dav: DavRequest = {
        request,
        grant,
        tree: new DavTree(options.reader, scope, {
          everyType: sync,
          ...(keptTargets && { keptTargets }),
        }),
        roleTree: new DavTree(options.reader, scope, { everyType: sync }),
        path: pathBelow(options.basePath, new URL(request.url).pathname),
        sync,
      };
      // LOCK and UNLOCK answer for the lock themselves; every other write
      // to a locked path needs its holder and its token.
      if (
        isWriteMethod(method) &&
        method !== "LOCK" &&
        method !== "UNLOCK" &&
        dav.path &&
        !permitted(server, dav, dav.path.segments)
      ) {
        return inert(locked());
      }
      // A person's kept folders are in memory before anything looks for
      // them, and every change to them is stored before it is answered.
      const scratch = server.scratch.forRequest();
      await scratch.open(grant.principal.userId);
      const response = await handlers[method]({ ...server, scratch }, dav);
      await scratch.settle();
      return inert(response);
    },
  }));
}

function isWriteMethod(method: DavMethod): boolean {
  return WRITE_METHODS.some((candidate) => candidate === method);
}

/** What a listing says of a node, as this request's app password sees it. */
async function propsFor(
  server: DavServer,
  dav: DavRequest,
  node: DavNode,
): Promise<DavResourceProps> {
  const props = nodeProps(node, server.options.basePath);
  const hold = await liveHold(server, dav, node);
  return hold
    ? {
        ...props,
        contentLength: hold.bytes.byteLength,
        etag: hold.etag,
        lastModified: hold.savedAt,
      }
    : props;
}

async function read(
  server: DavServer,
  dav: DavRequest,
  withBody: boolean,
): Promise<Response> {
  const { shapes, changes } = server.options;
  if (dav.sync && dav.path?.segments.join("/") === RELATED_PATH.join("/")) {
    return relatedAnswer(server, dav);
  }
  if (dav.sync && dav.path?.segments.join("/") === SEARCH_PATH.join("/")) {
    return searchAnswer(server, dav);
  }
  if (dav.sync && dav.path?.segments.join("/") === BRAINS_PATH.join("/")) {
    return brainsAnswer(server, dav);
  }
  if (dav.sync && dav.path?.segments.join("/") === RESOLVE_PATH.join("/")) {
    return resolveAnswer(server, dav);
  }
  if (dav.sync && dav.path?.segments.join("/") === COMMENTS_PATH.join("/")) {
    return commentsAnswer(server, dav);
  }
  if (
    dav.sync &&
    changes !== undefined &&
    dav.path?.segments.join("/") === CHANGES_PATH.join("/")
  ) {
    return changesAnswer(changes, dav);
  }
  if (
    dav.sync &&
    shapes !== undefined &&
    dav.path?.segments.join("/") === VAULT_SHAPES_PATH.join("/")
  ) {
    // A vault holds notes at its root and a folder per type; a type kept
    // inside another's folder has no place of its own to make a template or
    // a table for.
    const body = JSON.stringify({
      shapes: vaultShapes(shapes).filter(
        (shape) =>
          shape.entityType === NOTE_TYPE ||
          dav.tree.isFolderType(shape.entityType),
      ),
    });
    return new Response(withBody ? body : null, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: `"${computeContentHash(body)}"`,
      },
    });
  }
  const scratch = scratchAt(server, dav);
  if (scratch) {
    return new Response(withBody ? scratch.bytes : null, {
      status: 200,
      headers: {
        // Never rendered: an editor's file can hold anything.
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment",
        "Content-Length": String(scratch.bytes.byteLength),
        ETag: scratchEtag(scratch),
        "Last-Modified": scratch.modified.toUTCString(),
      },
    });
  }

  const node = await nodeAt(server, dav);
  if (!node) return notFound();
  if (node.kind === "folder") return folderHasNoContent();
  const hold = await liveHold(server, dav, node);
  if (hold) {
    // Not a read of the stored version: the mount's base stays the one its
    // held save was made over, so a save from the held text loses again.
    return new Response(withBody ? hold.bytes : null, {
      status: 200,
      headers: {
        "Content-Type": node.contentType,
        "Content-Length": String(hold.bytes.byteLength),
        ETag: hold.etag,
        "Last-Modified": hold.savedAt.toUTCString(),
      },
    });
  }
  // Reading a file is what a mount's next save without a version is based
  // on. The ETag is the content hash, quoted.
  await mountView(server, dav).held(node.etag.replace(/^"|"$/g, ""));
  return new Response(withBody ? await node.open() : null, {
    status: 200,
    headers: {
      "Content-Type": node.contentType,
      "Content-Length": String(node.size),
      ETag: node.etag,
      "Last-Modified": node.modified.toUTCString(),
    },
  });
}

async function propfind(server: DavServer, dav: DavRequest): Promise<Response> {
  // No Depth header means infinity (RFC 4918 §9.1), which is never served.
  const depth = dav.request.headers.get("depth");
  if (depth !== "0" && depth !== "1") {
    return new Response(davErrorXml("propfind-finite-depth"), {
      status: 403,
      headers: { "Content-Type": XML_TYPE },
    });
  }
  const { basePath } = server.options;

  const scratch = scratchAt(server, dav);
  if (scratch) return multistatus([scratchProps(scratch, basePath)]);

  const node = await nodeAt(server, dav);
  if (!node) return notFound();
  if (node.kind === "file" || depth === "0") {
    return multistatus([await propsFor(server, dav, node)]);
  }
  const userId = dav.grant.principal.userId;
  const stored = await dav.tree.children(node.segments);
  const names = new Set(stored.map(({ segments }) => segments.join("/")));
  // The new files this client sent empty and has not written yet.
  const awaited = dav.sync
    ? []
    : server.holds
        .newFiles(dav.grant.appPasswordId, node.segments)
        .filter((segments) => !names.has(segments.join("/")))
        .flatMap((segments) => awaitedFile(server, dav, segments) ?? []);
  const children = [...stored, ...awaited];
  const realFolders = new Set(
    children
      .filter((child) => child.kind === "folder")
      .map((child) => child.segments[child.segments.length - 1]),
  );
  return multistatus([
    nodeProps(node, basePath),
    ...(await Promise.all(
      children.map((child) => propsFor(server, dav, child)),
    )),
    ...server.scratch
      .listFolders(userId, node.segments)
      .filter((name) => !realFolders.has(name))
      .map((name) =>
        nodeProps(
          { kind: "folder", segments: [...node.segments, name] },
          basePath,
        ),
      ),
    ...server.scratch
      .list(userId, node.segments)
      .map((file) => scratchProps(file, basePath)),
  ]);
}

async function put(server: DavServer, dav: DavRequest): Promise<Response> {
  const { path } = dav;
  if (!path) return notFound();
  if (path.asFolder || path.segments.length === 0) return folderHasNoContent();
  // A part saved as the whole would drop the rest (RFC 9110, section 14.5).
  if (dav.request.headers.has("content-range")) {
    return new Response("The drive takes whole files, not a part of one", {
      status: 400,
    });
  }

  // The ceiling for any file; a save then applies the limit of its kind.
  const { maxFileBytes, maxAssetBytes } = server.options.writes;
  const bytes = await readBody(
    dav.request,
    Math.max(maxFileBytes, maxAssetBytes),
  );
  const userId = dav.grant.principal.userId;
  const scratch = isScratchPath(path.segments);
  if (!bytes) {
    if (!scratch) server.cleanups.expect(userId, path.segments);
    return new Response("The file is larger than the drive accepts", {
      status: 413,
    });
  }
  if (scratch) {
    // A folder's name has no extension either; it is not a temporary file.
    if (await folderExists(server, dav, path.segments)) {
      return folderHasNoContent();
    }
    return scratchWritten(server.scratch.put(userId, path.segments, bytes));
  }
  const outcome = await saveEntityFile(writeDeps(server, dav), {
    segments: path.segments,
    bytes,
    ifMatch: await namedVersion(server, dav, path.segments),
    onlyIfAbsent: dav.request.headers.get("if-none-match")?.trim() === "*",
    keepAsConflict:
      dav.sync &&
      dav.request.headers.get("x-brain-keep")?.trim() === "conflict",
    sentWhole: dav.sync,
    grant: dav.grant,
  });
  if (dav.sync) return syncWritten(server, dav, path.segments, bytes, outcome);
  // A refused save, or one stored in another form (it has no ETag), is an
  // upload a client takes as failed and cleans up after with a delete.
  if ("message" in outcome || outcome.etag === undefined) {
    server.cleanups.expect(userId, path.segments);
  } else {
    server.cleanups.forget(userId, path.segments);
  }
  await holdSave(server, dav, path.segments, bytes, outcome);
  return written(server, dav, path.segments, outcome);
}

/**
 * A sync client's save, answered with what the brain now holds: the stored
 * version's ETag, whether it was stored as sent or in another form, and the
 * conflict a losing save is kept as. Nothing is held back for it.
 */
async function syncWritten(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
  sent: Uint8Array,
  outcome: WriteOutcome,
): Promise<Response> {
  if ("message" in outcome) return written(server, dav, segments, outcome);
  server.holds.release(dav.grant.appPasswordId, segments);
  const saved = await dav.tree.entityAt(segments);
  const headers: Record<string, string> = {};
  if (saved) {
    headers["ETag"] = saved.file.etag;
    headers["X-Brain-Stored"] =
      outcome.conflictId !== undefined
        ? "conflict"
        : (await storedAsSent(saved.file, sent))
          ? "as-sent"
          : "other-form";
  }
  if (outcome.conflictId !== undefined) {
    headers["X-Brain-Conflict"] = outcome.conflictId;
  }
  if (outcome.status === 201) {
    server.scratch.forgetFolders(
      dav.grant.principal.userId,
      segments.slice(0, -1),
    );
  }
  return new Response(null, { status: outcome.status, headers });
}

/** Whether a stored file's bytes are the ones a save sent. */
async function storedAsSent(file: DavFile, sent: Uint8Array): Promise<boolean> {
  if (file.size !== sent.byteLength) return false;
  const stored = new Uint8Array(
    await new Response(await file.open()).arrayBuffer(),
  );
  return Buffer.from(stored).equals(Buffer.from(sent));
}

/**
 * A save answered as saved that the brain did not store as sent, kept as a
 * conflict, stored in another form, empty over an entry or empty for a new
 * file, is shown back as sent to the app password that sent it. rclone reads a file's size back after it uploads
 * it, and takes any other size as a corrupted upload it deletes and sends
 * again for as long as it is mounted. A save stored as sent ends the hold.
 */
async function holdSave(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
  bytes: Uint8Array<ArrayBuffer>,
  outcome: WriteOutcome,
): Promise<void> {
  if ("message" in outcome) return;
  const mount = dav.grant.appPasswordId;
  if (outcome.etag !== undefined) {
    server.holds.release(mount, segments);
    return;
  }
  if (outcome.awaitsContent) {
    server.holds.hold(mount, segments, { bytes });
    return;
  }
  const stored = await dav.tree.entityAt(segments);
  if (!stored) return;
  server.holds.hold(mount, segments, {
    bytes,
    storedHash: stored.entity.contentHash,
    conflictId: outcome.conflictId,
  });
}

async function remove(server: DavServer, dav: DavRequest): Promise<Response> {
  const { path } = dav;
  if (!path) return notFound();
  const conflictId =
    dav.sync && !path.asFolder ? settledConflict(path.segments) : undefined;
  if (conflictId !== undefined) return settleConflict(server, dav, conflictId);
  const userId = dav.grant.principal.userId;
  if (server.scratch.removeFolder(userId, path.segments)) return noContent();
  if (!path.asFolder && isScratchPath(path.segments)) {
    if (server.scratch.delete(userId, path.segments)) return noContent();
  }
  if (
    path.segments.length === 0 ||
    (await dav.tree.resolve(path.segments))?.kind === "folder"
  ) {
    // A folder goes when the last entity inside it does.
    return forbidden("The drive does not delete folders");
  }
  if (path.asFolder) return notFound();
  if (
    awaitedFile(server, dav, path.segments) &&
    !(await dav.tree.resolve(path.segments))
  ) {
    // A new file it sent empty: there is only the hold to drop.
    server.holds.release(dav.grant.appPasswordId, path.segments);
    server.cleanups.forget(userId, path.segments);
    await mountView(server, dav).forget();
    return noContent();
  }
  if (
    dav.request.headers.get("if-match") === null &&
    server.cleanups.take(userId, path.segments)
  ) {
    return new Response(
      "The file is kept: the save just before was refused or stored in another form. Delete it again to remove it.",
      { status: 409 },
    );
  }
  const outcome = await deleteEntityFile(writeDeps(server, dav), {
    segments: path.segments,
    ifMatch: await namedVersion(server, dav, path.segments),
    grant: dav.grant,
  });
  if (!("message" in outcome)) {
    server.holds.release(dav.grant.appPasswordId, path.segments);
  }
  return written(server, dav, path.segments, outcome);
}

/**
 * PROPPATCH is accepted and stores nothing. macOS and Windows set a file's
 * times and attributes after they save it, and report a refusal as an error
 * although the save went through. What a file's properties are is the
 * entity's to say, so the change is acknowledged and dropped.
 */
async function patchProperties(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const node = scratchAt(server, dav) ?? (await nodeAt(server, dav));
  if (!node || !dav.path) return notFound();
  const folder = "kind" in node && node.kind === "folder";
  const encoded = encodePath(dav.path.segments);
  return new Response(
    propertiesAcceptedXml(
      `${server.options.basePath}/${encoded}${folder && encoded ? "/" : ""}`,
    ),
    { status: 207, headers: { "Content-Type": XML_TYPE } },
  );
}

/**
 * A new folder is only a place to save into: it is the person's own, in
 * memory, until an entity is saved inside it, and that entity's id is what
 * makes the folder real. MKCOL on a folder that is there answers 405, which
 * clients that make parent folders before every upload take as done.
 */
async function makeFolder(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const { path } = dav;
  if (!path) return notFound();
  if ((await dav.request.arrayBuffer()).byteLength > 0) {
    return new Response("MKCOL takes no body", { status: 415 });
  }
  const { segments } = path;
  const userId = dav.grant.principal.userId;
  if (
    segments.length === 0 ||
    (await dav.tree.resolve(segments)) ||
    server.scratch.hasFolder(userId, segments) ||
    server.scratch.get(userId, segments)
  ) {
    return new Response("Already exists", {
      status: 405,
      headers: { Allow: "OPTIONS, PROPFIND" },
    });
  }
  if (!(await folderExists(server, dav, segments.slice(0, -1)))) {
    return new Response("The parent folder does not exist", { status: 409 });
  }
  // Every folder at the root is an entity type; inside one, a folder is an
  // id segment and may have any name. A hidden folder is neither: it is the
  // desktop's own and never holds an entity.
  const [type] = segments;
  if (
    !isHiddenPath(segments) &&
    (type === undefined || !dav.tree.isFolderType(type))
  ) {
    return forbidden("Only an entity type can be a folder here");
  }
  server.scratch.makeFolder(userId, segments);
  return new Response(null, { status: 201 });
}

/**
 * MOVE is how an editor finishes an atomic save: it wrote a temporary file
 * and renames it onto the real one. That rename is a save of the temporary
 * file's bytes. Renaming an entity is not offered, except onto a temporary
 * name, which is an editor's backup.
 */
async function move(server: DavServer, dav: DavRequest): Promise<Response> {
  const header = dav.request.headers.get("destination");
  if (!header) return new Response("Destination required", { status: 400 });
  const destination = destinationPath(
    server.options.basePath,
    dav.request,
    header,
  );
  // RFC 4918 §9.9.4: a destination this server cannot accept.
  if (!destination) {
    return new Response("Destination is not on this drive", { status: 502 });
  }

  const { path } = dav;
  if (!path) return notFound();
  if (!permitted(server, dav, destination.segments)) return locked();
  const overwrite = dav.request.headers.get("overwrite")?.toUpperCase() !== "F";
  if (path.asFolder) return forbidden("The drive does not rename files");
  if (!isScratchPath(path.segments)) {
    return isScratchPath(destination.segments)
      ? backUp(server, dav, path.segments, destination.segments, overwrite)
      : rename(server, dav, path.segments, destination.segments);
  }
  const userId = dav.grant.principal.userId;
  const source = server.scratch.get(userId, path.segments);
  if (!source) return notFound();

  if (isScratchPath(destination.segments)) {
    if (!overwrite && server.scratch.get(userId, destination.segments)) {
      return preconditionFailed("The destination exists");
    }
    const renamed = server.scratch.rename(
      userId,
      path.segments,
      destination.segments,
    );
    return renamed === "missing"
      ? notFound()
      : new Response(null, { status: renamed === "created" ? 201 : 204 });
  }

  if (!overwrite && (await dav.tree.entityAt(destination.segments))) {
    return preconditionFailed("The destination exists");
  }
  const outcome = await saveEntityFile(writeDeps(server, dav), {
    segments: destination.segments,
    bytes: source.bytes,
    ifMatch: null,
    grant: dav.grant,
  });
  // A refused save keeps the temporary file: the editor still has its work.
  if (outcome.status < 300) {
    server.scratch.delete(userId, path.segments);
    // A newer save of the file: an earlier one is no longer shown back.
    server.holds.release(dav.grant.appPasswordId, destination.segments);
    if ("awaitsContent" in outcome)
      await holdSave(server, dav, destination.segments, source.bytes, outcome);
  }
  return written(server, dav, destination.segments, outcome);
}

/** Rename a note by its file, and move what the mount held with it. */
async function rename(
  server: DavServer,
  dav: DavRequest,
  from: string[],
  to: string[],
): Promise<Response> {
  const outcome = await renameNoteFile(writeDeps(server, dav), {
    from,
    to,
    grant: dav.grant,
  });
  if (outcome.status < 300) {
    const mount = dav.grant.appPasswordId;
    // What this mount held of the old name is the renamed note's.
    const held = await server.mounts.get(mount, from.join("/"));
    await server.mounts.forget(mount, from.join("/"));
    if (held) {
      await (held.hash === undefined
        ? server.mounts.awaitsContent(mount, to.join("/"))
        : server.mounts.held(mount, to.join("/"), held.hash));
    }
    server.holds.release(mount, from);
  }
  return written(server, dav, to, outcome);
}

/**
 * An editor that keeps a backup renames the file it is about to save onto
 * the backup's name (`note.md` → `note.md~`) and then writes the file anew.
 * Refusing that rename makes neovim copy the file and delete the original
 * instead (`vim_rename`), which deletes the entity. So a rename of an entity
 * onto a temporary name is taken as the backup: the file's bytes are copied
 * to the person's temporary files and the entity stays, for the save that
 * follows to replace.
 */
async function backUp(
  server: DavServer,
  dav: DavRequest,
  source: string[],
  destination: string[],
  overwrite: boolean,
): Promise<Response> {
  const located = await dav.tree.entityAt(source);
  if (!located) return notFound();
  const userId = dav.grant.principal.userId;
  if (!overwrite && server.scratch.get(userId, destination)) {
    return preconditionFailed("The destination exists");
  }
  const bytes = new Uint8Array(
    await new Response(await located.file.open()).arrayBuffer(),
  );
  return scratchWritten(server.scratch.put(userId, destination, bytes));
}

/**
 * LOCK takes a path's exclusive write lock, or, when the request names a
 * token it holds and sends no lock body, refreshes it. A client creating a
 * file locks its name first; that lock is granted and creates nothing.
 */
async function lock(server: DavServer, dav: DavRequest): Promise<Response> {
  const { path } = dav;
  if (!path || path.segments.length === 0) return notFound();
  // The drive's own calls are not files: a lock there would only keep
  // other people from asking, settling and publishing.
  if (path.segments[0] === BRAIN_FOLDER) {
    return forbidden("There is nothing to lock here");
  }
  const userId = dav.grant.principal.userId;
  const seconds = requestedLockSeconds(dav.request.headers.get("timeout"));
  const ifHeader = dav.request.headers.get("if");
  const hasBody = (await dav.request.arrayBuffer()).byteLength > 0;

  if (ifHeader && !hasBody) {
    const refreshed = server.locks.refresh(
      path.segments,
      userId,
      ifHeader,
      seconds,
    );
    return refreshed
      ? lockGranted(server, path.segments, refreshed, 200)
      : preconditionFailed("No such lock to refresh");
  }
  const granted = server.locks.acquire(path.segments, userId, seconds);
  if (!granted) return locked();
  const exists =
    scratchAt(server, dav) !== undefined ||
    (await nodeAt(server, dav)) !== undefined;
  return lockGranted(server, path.segments, granted, exists ? 200 : 201);
}

function lockGranted(
  server: DavServer,
  segments: string[],
  granted: { token: string; seconds: number },
  status: 200 | 201,
): Response {
  return new Response(
    lockDiscoveryXml({
      ...granted,
      href: `${server.options.basePath}/${encodePath(segments)}`,
    }),
    {
      status,
      headers: {
        "Content-Type": XML_TYPE,
        "Lock-Token": `<${granted.token}>`,
      },
    },
  );
}

async function unlock(server: DavServer, dav: DavRequest): Promise<Response> {
  const { path } = dav;
  if (!path) return notFound();
  const token = /<([^>]+)>/.exec(
    dav.request.headers.get("lock-token") ?? "",
  )?.[1];
  if (!token) return new Response("Lock-Token required", { status: 400 });
  return server.locks.release(path.segments, dav.grant.principal.userId, token)
    ? noContent()
    : new Response("No such lock", { status: 409 });
}

function optionsResponse(): Response {
  return new Response(null, {
    status: 200,
    headers: { DAV: "1, 2", Allow: ALLOW, "MS-Author-Via": "DAV" },
  });
}
