import type { AuthAppPasswordGrant } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { DavFile } from "./dav-tree";
import type { WriteDeps } from "./dav-write-deps";

export interface SaveRequest {
  segments: string[];
  bytes: Uint8Array;
  /** The `If-Match` header, when the client named the version it edited. */
  ifMatch: string | null;
  /** True for `If-None-Match: *`: save only if no file is there yet. */
  onlyIfAbsent?: boolean;
  /**
   * A sync client's save that loses (a newer version, or a name taken) is
   * kept as a conflict instead of refused. The client has its own copy and
   * shows the person where the other version went.
   */
  keepAsConflict?: boolean;
  /**
   * The client sends a file only once it is written, as a sync client does:
   * an empty one is what the person made of it.
   */
  sentWhole?: boolean;
  grant: AuthAppPasswordGrant;
}

export interface Located {
  entity: BaseEntity;
  file: DavFile;
}

/** Whether an `If-Match` header, when sent, names the current version. */
export function matches(ifMatch: string | null, etag: string): boolean {
  return ifMatch === null || ifMatch === "*" || ifMatch === etag;
}

export function parentExists(
  deps: WriteDeps,
  request: SaveRequest,
): Promise<boolean> {
  return deps.folderExists(request.segments.slice(0, -1));
}

export function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not text: the caller answers that the file cannot be an entity.
    return undefined;
  }
}
