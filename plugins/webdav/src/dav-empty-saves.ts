import { unwrittenFile } from "@brains/entity-placement";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  decodeUtf8,
  matches,
  type Located,
  type SaveRequest,
} from "./dav-save-request";
import type { WriteDeps } from "./dav-write-deps";
import { stale, taken, type WriteOutcome } from "./dav-write-outcomes";
import { defaultVisibility, refusal } from "./dav-write-permission";

/** Whether a sent file is text with nothing written in it yet. */
export function isUnwritten(bytes: Uint8Array): boolean {
  const text = decodeUtf8(bytes);
  return text !== undefined && unwrittenFile(text) !== undefined;
}

/**
 * An empty file sent over an entry that has text or bytes: a client emptying
 * the file before it writes it, in a save of its own. It is answered as saved,
 * so the client goes on to send the rest, and changes nothing: a client that
 * stops here has not emptied the entry. No ETag is named, as the stored version is
 * not what was sent.
 */
export async function takeEmptySave(
  deps: WriteDeps,
  request: SaveRequest,
  { entity: existing, file }: Located,
): Promise<WriteOutcome> {
  if (request.onlyIfAbsent) return taken();
  if (!matches(request.ifMatch, file.etag)) return stale();
  const refused = await refusal(deps, request.grant, "update", existing, [
    "update",
  ]);
  if (refused) return refused;
  // What follows is over the version emptied here, unless this
  // mount last held an older one: then it loses, as it would on its own.
  if (request.ifMatch !== null || (await deps.mount.base()) === undefined) {
    await deps.mount.held(existing.contentHash);
  }
  return { status: 204 };
}

/** The mount's base for a new file it sent empty: no version at all. */
const NO_VERSION = "";

/**
 * An empty file sent for a new name that no entity can be made of: bytes
 * that are no image, or a document its type cannot read. A client that
 * creates a file before it writes it goes on to send the rest, and that save
 * creates the entity. Until then nothing is stored, and no ETag is named.
 */
export async function takeEmptyCreate(
  deps: WriteDeps,
  request: SaveRequest,
  placement: Pick<BaseEntity, "entityType" | "id">,
): Promise<WriteOutcome> {
  const refused = await refusal(
    deps,
    request.grant,
    "create",
    {
      ...placement,
      visibility: await defaultVisibility(
        deps,
        request.grant,
        placement.entityType,
      ),
    },
    ["create"],
  );
  if (refused) return refused;
  // A file somebody else makes under this name meanwhile is a newer one.
  await deps.mount.held(NO_VERSION);
  return { status: 201, awaitsContent: true };
}
