import type { WriteOutcome } from "./dav-write-outcomes";
import type { ScratchFile } from "./dav-scratch";
import type { DavNode } from "./dav-tree";
import { multistatusXml, type DavResourceProps } from "./dav-xml";
import type { DavRequest, DavServer } from "./dav-request";

export const XML_TYPE = 'application/xml; charset="utf-8"';

/**
 * The drive shares its origin with Studio and the session cookie, so nothing
 * it serves may run as a page there: content types are never sniffed and a
 * document opened in a browser is sandboxed. Everything is private to the
 * caller, so nothing is cached by an intermediary.
 */
const INERT_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "sandbox",
  "Cache-Control": "no-store",
};

export function jsonAnswer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/** The answer to a write; a created entity makes its folders real. */
export function written(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
  outcome: WriteOutcome,
): Response {
  if ("message" in outcome) {
    return new Response(outcome.message, { status: outcome.status });
  }
  if (outcome.status === 201 && !outcome.awaitsContent) {
    server.scratch.forgetFolders(
      dav.grant.principal.userId,
      segments.slice(0, -1),
    );
  }
  return new Response(null, {
    status: outcome.status,
    headers: outcome.etag ? { ETag: outcome.etag } : {},
  });
}

export function scratchWritten(
  outcome: "created" | "replaced" | "full",
): Response {
  return outcome === "full"
    ? new Response("Too many temporary files", { status: 507 })
    : new Response(null, { status: outcome === "created" ? 201 : 204 });
}

export function nodeProps(node: DavNode, basePath: string): DavResourceProps {
  const displayName = node.segments[node.segments.length - 1] ?? "";
  if (node.kind === "folder") {
    const encoded = encodePath(node.segments);
    return {
      href: encoded ? `${basePath}/${encoded}/` : `${basePath}/`,
      displayName,
      collection: true,
    };
  }
  return {
    href: `${basePath}/${encodePath(node.segments)}`,
    displayName,
    collection: false,
    contentLength: node.size,
    contentType: node.contentType,
    etag: node.etag,
    lastModified: node.modified,
  };
}

export function scratchProps(
  file: ScratchFile,
  basePath: string,
): DavResourceProps {
  return {
    href: `${basePath}/${encodePath(file.segments)}`,
    displayName: file.segments[file.segments.length - 1] ?? "",
    collection: false,
    contentLength: file.bytes.byteLength,
    contentType: "application/octet-stream",
    etag: scratchEtag(file),
    lastModified: file.modified,
  };
}

export function scratchEtag(file: ScratchFile): string {
  return `"scratch-${file.modified.getTime()}-${file.bytes.byteLength}"`;
}

export function encodePath(segments: string[]): string {
  return segments.map(encodeURIComponent).join("/");
}

export function multistatus(resources: DavResourceProps[]): Response {
  return new Response(multistatusXml(resources), {
    status: 207,
    headers: { "Content-Type": XML_TYPE },
  });
}

export function challenge(realm: string): Response {
  return new Response("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": `Basic realm="${realm.replace(/["\\]/g, "")}", charset="UTF-8"`,
    },
  });
}

export function folderHasNoContent(): Response {
  return new Response("A folder has no content", {
    status: 405,
    headers: { Allow: "OPTIONS, PROPFIND" },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function notFound(): Response {
  return new Response("Not found", { status: 404 });
}

export function forbidden(message: string): Response {
  return new Response(message, { status: 403 });
}

export function locked(): Response {
  return new Response("The file is locked", { status: 423 });
}

export function preconditionFailed(message: string): Response {
  return new Response(message, { status: 412 });
}

export function inert(response: Response): Response {
  const headers = new Headers(response.headers);
  Object.entries(INERT_HEADERS).forEach(([name, value]) =>
    headers.set(name, value),
  );
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}
